import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  Request,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PortfolioService } from './portfolio.service';
import { PortfolioInstrumentsService } from './portfolio-instruments.service';
import {
  ChartPoint,
  CreateOrderDto,
  CreateSipDto,
  IndexResponse,
  InstrumentResponse,
  PortfolioHoldingResponse,
  PortfolioSummaryResponse,
  SipResponse,
  TradeOrderResponse,
  UpdateSipStatusDto,
} from './portfolio.types';

/**
 * Handles /api/portfolio routes:
 * - Instruments catalog with filters and freshness indicators
 * - Market indices with sparklines
 * - Instrument historical chart series
 * - Trade order placement and trade history
 */
@Controller('portfolio')
@UseGuards(JwtAuthGuard)
export class PortfolioController {
  constructor(
    private readonly portfolioService: PortfolioService,
    private readonly portfolioInstrumentsService: PortfolioInstrumentsService,
  ) {}

  @Get('instruments')
  async getInstruments(
    @Query('class') assetClass?: string,
    @Query('q') q?: string,
    @Query('sort') sort?: 'gainers' | 'losers',
    @Query('limit') limit?: string,
  ): Promise<InstrumentResponse[]> {
    return this.portfolioInstrumentsService.getInstruments({
      assetClass,
      q,
      sort,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Get('indices')
  async getIndices(): Promise<IndexResponse[]> {
    return this.portfolioInstrumentsService.getIndices();
  }

  @Get('performance')
  async getPerformance(
    @Request() req: { user: { userId: string } },
    @Query('range') range?: string,
  ): Promise<ChartPoint[]> {
    return this.portfolioInstrumentsService.getPortfolioPerformance(
      req.user.userId,
      range,
    );
  }

  @Get('instruments/:id')
  async getInstrumentById(@Param('id') id: string): Promise<InstrumentResponse> {
    return this.portfolioInstrumentsService.getInstrumentById(id);
  }

  @Get('instruments/:id/chart')
  async getInstrumentChart(
    @Param('id') id: string,
    @Query('range') range?: string,
  ): Promise<ChartPoint[]> {
    return this.portfolioInstrumentsService.getInstrumentChart(id, range);
  }

  @Post('orders')
  async createOrder(
    @Request() req: { user: { userId: string } },
    @Body() dto: CreateOrderDto,
  ): Promise<TradeOrderResponse> {
    return this.portfolioService.createOrder(req.user.userId, dto);
  }

  @Get('orders')
  async getOrders(
    @Request() req: { user: { userId: string } },
    @Query('limit') limit?: string,
    @Query('status') status?: string,
  ): Promise<TradeOrderResponse[]> {
    return this.portfolioService.getOrders(req.user.userId, {
      limit: limit ? parseInt(limit, 10) : undefined,
      status,
    });
  }

  @Get('holdings')
  async getHoldings(
    @Request() req: { user: { userId: string } },
  ): Promise<PortfolioHoldingResponse[]> {
    return this.portfolioService.getHoldings(req.user.userId);
  }

  @Get('summary')
  async getSummary(
    @Request() req: { user: { userId: string } },
  ): Promise<PortfolioSummaryResponse> {
    return this.portfolioService.getSummary(req.user.userId);
  }

  @Get('sips')
  async getSips(
    @Request() req: { user: { userId: string } },
  ): Promise<SipResponse[]> {
    return this.portfolioService.getSips(req.user.userId);
  }

  @Post('sips')
  async createSip(
    @Request() req: { user: { userId: string } },
    @Body() dto: CreateSipDto,
  ): Promise<SipResponse> {
    return this.portfolioService.createSip(req.user.userId, dto);
  }

  @Patch('sips/:id/status')
  async updateSipStatus(
    @Request() req: { user: { userId: string } },
    @Param('id') id: string,
    @Body() dto: UpdateSipStatusDto,
  ): Promise<SipResponse> {
    return this.portfolioService.updateSipStatus(
      req.user.userId,
      id,
      dto.status,
    );
  }

  @Post('sips/run-due')
  async runDueSips() {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('Dev endpoints disabled in production');
    }
    return this.portfolioService.executeDueSips();
  }
}
