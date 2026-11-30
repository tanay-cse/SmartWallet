import { Test, TestingModule } from '@nestjs/testing';
import { BudgetService } from './budget.service';
import { PrismaService } from '../prisma/prisma.service';

describe('BudgetService - getSurplus', () => {
  let service: BudgetService;
  let mockPrisma: any;

  beforeEach(async () => {
    mockPrisma = {
      budget: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
      },
      budgetEntry: {
        upsert: jest.fn(),
      },
      transaction: {
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BudgetService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<BudgetService>(BudgetService);
  });

  it('should return 0 for income, expenses, surplus, savingsRate when user has no transactions', async () => {
    mockPrisma.transaction.findMany.mockResolvedValue([]);

    const result = await service.getSurplus('user-1', '2026-11');

    expect(result).toEqual({
      income: 0,
      expenses: 0,
      surplus: 0,
      savingsRate: 0,
    });
    expect(mockPrisma.transaction.findMany).toHaveBeenCalledWith({
      where: {
        card: { userId: 'user-1' },
        txnTime: {
          gte: new Date(Date.UTC(2026, 10, 1, 0, 0, 0, 0)),
          lte: new Date(Date.UTC(2026, 11, 0, 23, 59, 59, 999)),
        },
        status: { not: 'FAILED' },
      },
    });
  });

  it('should compute expenses correctly from spending transactions', async () => {
    mockPrisma.transaction.findMany.mockResolvedValue([
      { amount: 1500, category: 'dining', txnTime: new Date() },
      { amount: 3500, category: 'groceries', txnTime: new Date() },
    ]);

    const result = await service.getSurplus('user-1', '2026-11');

    expect(result).toEqual({
      income: 0,
      expenses: 5000,
      surplus: -5000,
      savingsRate: 0,
    });
  });

  it('should compute income, expenses, surplus, and savingsRate correctly when both exist', async () => {
    mockPrisma.transaction.findMany.mockResolvedValue([
      { amount: 80000, category: 'salary', txnTime: new Date() },
      { amount: 20000, category: 'freelance', txnTime: new Date() },
      { amount: 25000, category: 'rent', txnTime: new Date() },
      { amount: 15000, category: 'shopping', txnTime: new Date() },
    ]);

    const result = await service.getSurplus('user-1', '2026-11');

    // income = 100,000, expenses = 40,000, surplus = 60,000, savingsRate = 60.0%
    expect(result).toEqual({
      income: 100000,
      expenses: 40000,
      surplus: 60000,
      savingsRate: 60,
    });
  });

  it('should treat negative transactions as income / refunds', async () => {
    mockPrisma.transaction.findMany.mockResolvedValue([
      { amount: -5000, category: 'refund', txnTime: new Date() },
      { amount: 2000, category: 'groceries', txnTime: new Date() },
    ]);

    const result = await service.getSurplus('user-1', '2026-11');

    expect(result.income).toBe(5000);
    expect(result.expenses).toBe(2000);
    expect(result.surplus).toBe(3000);
    expect(result.savingsRate).toBe(60);
  });

  it('should default to current month when no month is passed', async () => {
    mockPrisma.transaction.findMany.mockResolvedValue([]);

    const result = await service.getSurplus('user-1');

    expect(result).toBeDefined();
    expect(mockPrisma.transaction.findMany).toHaveBeenCalled();
  });
});
