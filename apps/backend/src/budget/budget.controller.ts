import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BudgetService, BudgetSurplusResponse } from './budget.service';

@UseGuards(JwtAuthGuard)
@Controller('budget')
export class BudgetController {
  constructor(private readonly budgetService: BudgetService) {}

  // GET /budget/surplus (full path /api/budget/surplus)
  @Get('surplus')
  getSurplus(
    @Req() req: { user: { userId: string; email?: string } },
    @Query('month') month?: string,
  ): Promise<BudgetSurplusResponse> {
    return this.budgetService.getSurplus(req.user.userId, month);
  }

  // POST /budget
  @Post()
  createBudget(
    @Req() req: { user: { userId: string; email: string } },
    @Body()
    body: {
      month: string;
      totalLimit: number;
      entries: {
        category: string;
        limitAmt: number;
      }[];
    },
  ) {
    return this.budgetService.createBudget(req.user.userId, body);
  }

  // GET /budget?month=2026-09
  @Get()
  getBudget(
    @Req() req: { user: { userId: string; email: string } },
    @Query('month') month: string,
  ) {
    return this.budgetService.getBudget(req.user.userId, month);
  }

  // PUT /budget/:budgetId/entries
  @Put(':budgetId/entries')
  updateCategoryBudget(
    @Req() req: { user: { userId: string; email: string } },
    @Param('budgetId') budgetId: string,
    @Body()
    body: {
      category: string;
      limitAmt: number;
    },
  ) {
    return this.budgetService.upsertBudgetEntry(
      req.user.userId,
      budgetId,
      body,
    );
  }
}
