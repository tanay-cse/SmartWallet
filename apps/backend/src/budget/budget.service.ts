import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface BudgetSurplusResponse {
  income: number;
  expenses: number;
  surplus: number;
  savingsRate: number;
}

@Injectable()
export class BudgetService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Calculates monthly income, expenses, surplus, and savings rate.
   * Computed from transactions (expenses) and income entries for the current month.
   */
  async getSurplus(
    userId: string,
    monthStr?: string,
  ): Promise<BudgetSurplusResponse> {
    const now = new Date();
    const targetMonth =
      monthStr ||
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const [yearStr, mStr] = targetMonth.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(mStr, 10);

    const startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    const transactions = await this.prisma.transaction.findMany({
      where: {
        card: { userId },
        txnTime: {
          gte: startDate,
          lte: endDate,
        },
        status: { not: 'FAILED' },
      },
    });

    let income = 0;
    let expenses = 0;

    const incomeCategories = new Set([
      'income',
      'salary',
      'freelance',
      'dividend',
      'interest',
      'deposit',
    ]);

    for (const txn of transactions) {
      const cat = (txn.category || '').toLowerCase().trim();
      if (incomeCategories.has(cat) || txn.amount < 0) {
        income += Math.abs(txn.amount);
      } else {
        expenses += txn.amount;
      }
    }

    income = Math.round(income * 100) / 100;
    expenses = Math.round(expenses * 100) / 100;
    const surplus = Math.round((income - expenses) * 100) / 100;
    const savingsRate =
      income > 0 ? Math.round(((income - expenses) / income) * 1000) / 10 : 0;

    return {
      income,
      expenses,
      surplus,
      savingsRate,
    };
  }

  // Create a monthly budget
  async createBudget(
    userId: string,
    data: {
      month: string;
      totalLimit: number;
      entries: {
        category: string;
        limitAmt: number;
      }[];
    },
  ) {
    const totalAllocated = data.entries.reduce(
      (sum, entry) => sum + Number(entry.limitAmt),
      0,
    );

    if (totalAllocated > Number(data.totalLimit)) {
      throw new BadRequestException(
        'Total category allocation cannot exceed total budget limit',
      );
    }

    return this.prisma.budget.create({
      data: {
        userId,
        month: data.month,
        totalLimit: Number(data.totalLimit),
        budgetEntries: {
          create: data.entries.map((entry) => ({
            category: entry.category.toLowerCase(),
            limitAmt: Number(entry.limitAmt),
          })),
        },
      },
      include: {
        budgetEntries: true,
      },
    });
  }

  // Get a user's budget for a particular month
  async getBudget(userId: string, month: string) {
    const budget = await this.prisma.budget.findUnique({
      where: {
        userId_month: {
          userId,
          month,
        },
      },
      include: {
        budgetEntries: {
          include: {
            transactions: true,
          },
        },
      },
    });

    if (!budget) {
      throw new NotFoundException('Budget not found');
    }

    // Calculate category-wise spending and remaining amount
    const categories = budget.budgetEntries.map((entry) => {
      const spent = entry.transactions.reduce(
        (sum, transaction) => sum + transaction.amount,
        0,
      );

      return {
        entryId: entry.entryId,
        category: entry.category,
        limitAmt: entry.limitAmt,
        spent,
        remaining: entry.limitAmt - spent,
      };
    });

    const totalSpent = categories.reduce(
      (sum, category) => sum + category.spent,
      0,
    );

    return {
      budgetId: budget.budgetId,
      month: budget.month,
      totalLimit: budget.totalLimit,
      totalSpent,
      totalRemaining: budget.totalLimit - totalSpent,
      categories,
    };
  }

  // Add or update a category allocation
  async upsertBudgetEntry(
    userId: string,
    budgetId: string,
    data: {
      category: string;
      limitAmt: number;
    },
  ) {
    const budget = await this.prisma.budget.findFirst({
      where: {
        budgetId,
        userId,
      },
      include: {
        budgetEntries: true,
      },
    });

    if (!budget) {
      throw new NotFoundException('Budget not found');
    }

    const category = data.category.toLowerCase();

    const otherEntries = budget.budgetEntries.filter(
      (entry) => entry.category !== category,
    );

    const totalOtherLimits = otherEntries.reduce(
      (sum, entry) => sum + entry.limitAmt,
      0,
    );

    if (totalOtherLimits + Number(data.limitAmt) > budget.totalLimit) {
      throw new BadRequestException(
        'Category allocation exceeds total budget limit',
      );
    }

    return this.prisma.budgetEntry.upsert({
      where: {
        budgetId_category: {
          budgetId,
          category,
        },
      },
      update: {
        limitAmt: Number(data.limitAmt),
      },
      create: {
        budgetId,
        category,
        limitAmt: Number(data.limitAmt),
      },
    });
  }
}
