import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  BucketAllocation,
  CreateOrderDto,
  InstrumentResponse,
  OrderFilterDto,
  PortfolioHoldingResponse,
  PortfolioSummaryResponse,
  TradeOrderResponse,
} from './portfolio.types';
import { isInstrumentStale } from './portfolio-instruments.service';
import { xirr, CashFlow } from './xirr.util';

/**
 * Executes OPEN limit orders whose price condition is now met.
 * Can be called standalone or via PortfolioService.matchOpenOrders.
 */
export async function matchOpenOrders(
  prisma: PrismaService,
): Promise<number> {
  const logger = new Logger('matchOpenOrders');
  if (!prisma || !prisma.tradeOrder) return 0;
  const openOrders = await prisma.tradeOrder.findMany({
    where: { status: 'OPEN' },
    include: { instrument: true },
  });

  let executedCount = 0;

  for (const order of openOrders) {
    const currentPrice = order.instrument?.price;
    const limitPrice = order.limitPrice;

    if (!order.instrument || !currentPrice || !limitPrice) continue;

    let shouldExecute = false;
    if (order.side === 'BUY' && currentPrice <= limitPrice) {
      shouldExecute = true;
    } else if (order.side === 'SELL' && currentPrice >= limitPrice) {
      shouldExecute = true;
    }

    if (!shouldExecute) continue;

    try {
      await prisma.$transaction(async (tx) => {
        if (order.side === 'BUY') {
          // Funding card check
          const firstCard = await tx.card.findFirst({
            where: { userId: order.userId },
            orderBy: { cardId: 'asc' },
          });
          if (!firstCard) {
            logger.warn(
              `Cannot execute limit BUY order ${order.orderId}: user has no cards`,
            );
            return;
          }

          // Atomically acquire OPEN -> EXECUTED transition
          const updateRes = await tx.tradeOrder.updateMany({
            where: { orderId: order.orderId, status: 'OPEN' },
            data: {
              status: 'EXECUTED',
              price: currentPrice,
            },
          });

          if (updateRes.count !== 1) {
            // Another concurrent runner already claimed or executed this order
            return;
          }

          // Create investment transaction
          await tx.transaction.create({
            data: {
              cardId: firstCard.cardId,
              amount: order.amount,
              category: 'INVESTMENT',
              paymentRail: 'UPI',
              status: 'SUCCESS',
              txnTime: new Date(),
            },
          });

          // Holding upsert with weighted average price
          const holding = await tx.portfolioHolding.findUnique({
            where: {
              userId_instrumentId: {
                userId: order.userId,
                instrumentId: order.instrumentId,
              },
            },
          });

          if (!holding) {
            await tx.portfolioHolding.create({
              data: {
                userId: order.userId,
                instrumentId: order.instrumentId,
                quantity: order.quantity,
                avgPrice: Math.round(currentPrice * 100) / 100,
              },
            });
          } else {
            const currentTotalCost = holding.quantity * holding.avgPrice;
            const newCost = order.quantity * currentPrice;
            const totalQty = holding.quantity + order.quantity;
            const newAvgPrice =
              Math.round(((currentTotalCost + newCost) / totalQty) * 100) / 100;

            await tx.portfolioHolding.update({
              where: { holdingId: holding.holdingId },
              data: {
                quantity: Math.round(totalQty * 1000000) / 1000000,
                avgPrice: newAvgPrice,
              },
            });
          }

          executedCount++;
        } else if (order.side === 'SELL') {
          const holding = await tx.portfolioHolding.findUnique({
            where: {
              userId_instrumentId: {
                userId: order.userId,
                instrumentId: order.instrumentId,
              },
            },
          });

          // Re-check holding quantity at execution time
          if (!holding || holding.quantity < order.quantity) {
            logger.warn(
              `Cannot execute limit SELL order ${order.orderId}: insufficient holdings (${
                holding ? holding.quantity : 0
              } < ${order.quantity}). Cancelling order.`,
            );
            // Cancel order if holding is now insufficient
            await tx.tradeOrder.updateMany({
              where: { orderId: order.orderId, status: 'OPEN' },
              data: { status: 'CANCELLED' },
            });
            return;
          }

          // Atomically acquire OPEN -> EXECUTED transition
          const updateRes = await tx.tradeOrder.updateMany({
            where: { orderId: order.orderId, status: 'OPEN' },
            data: {
              status: 'EXECUTED',
              price: currentPrice,
            },
          });

          if (updateRes.count !== 1) {
            return;
          }

          const remaining = holding.quantity - order.quantity;
          if (remaining <= 0.000001) {
            await tx.portfolioHolding.delete({
              where: { holdingId: holding.holdingId },
            });
          } else {
            await tx.portfolioHolding.update({
              where: { holdingId: holding.holdingId },
              data: {
                quantity: Math.round(remaining * 1000000) / 1000000,
              },
            });
          }

          executedCount++;
        }
      });
    } catch (err: any) {
      logger.error(
        `Failed to execute open order ${order.orderId}: ${err.message}`,
      );
    }
  }

  return executedCount;
}

/** Portfolio / Trade Service — order placement, execution, and trade history */
@Injectable()
export class PortfolioService {
  private readonly logger = new Logger(PortfolioService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Delegates to standalone matchOpenOrders function.
   */
  async matchOpenOrders(): Promise<number> {
    return matchOpenOrders(this.prisma);
  }

  /**
   * Places a trade order (BUY/SELL) adhering to KYC, asset class rules,
   * immediate vs. limit order execution, holding adjustments, and UPI funding.
   */
  async createOrder(
    userId: string,
    dto: CreateOrderDto,
  ): Promise<TradeOrderResponse> {
    // 1. KYC gate: user must be verified (case-insensitive)
    const user = await this.prisma.user.findUnique({
      where: { userId },
      select: { userId: true, kycStatus: true },
    });

    if (!user || (user.kycStatus || '').trim().toLowerCase() !== 'verified') {
      throw new ForbiddenException(
        'KYC verification required. Complete your KYC verification before placing investment orders.',
      );
    }

    // 2. Instrument validation
    if (!dto.instrumentId) {
      throw new BadRequestException('instrumentId is required');
    }

    const inst = await this.prisma.instrument.findUnique({
      where: { instrumentId: dto.instrumentId },
    });

    if (!inst || !inst.isActive) {
      throw new NotFoundException(
        `Instrument '${dto.instrumentId}' not found or is inactive`,
      );
    }

    const side = dto.side;
    if (side !== 'BUY' && side !== 'SELL') {
      throw new BadRequestException("side must be either 'BUY' or 'SELL'");
    }

    const kind = dto.kind;
    if (kind !== 'MARKET' && kind !== 'LUMPSUM' && kind !== 'LIMIT') {
      throw new BadRequestException(
        "kind must be 'MARKET', 'LUMPSUM', or 'LIMIT'",
      );
    }

    let execQuantity = 0;
    let orderAmount = 0;
    let gstAmount: number | undefined = undefined;

    // 3. Asset class specific quantity / amount rules
    if (inst.assetClass === 'stock') {
      // Stocks require integer quantity
      if (
        dto.quantity === undefined ||
        dto.quantity === null ||
        !Number.isInteger(dto.quantity) ||
        dto.quantity <= 0
      ) {
        throw new BadRequestException(
          'Stocks require an integer quantity greater than 0',
        );
      }
      execQuantity = dto.quantity;
      if (kind === 'LIMIT') {
        if (!dto.limitPrice || dto.limitPrice <= 0) {
          throw new BadRequestException(
            'limitPrice is required and must be > 0 for LIMIT orders',
          );
        }
        orderAmount = Math.round(execQuantity * dto.limitPrice * 100) / 100;
      } else {
        orderAmount = Math.round(execQuantity * inst.price * 100) / 100;
      }
    } else {
      // MF, Gold, Silver
      if (side === 'BUY') {
        if (
          dto.amount === undefined ||
          dto.amount === null ||
          typeof dto.amount !== 'number' ||
          dto.amount <= 0
        ) {
          throw new BadRequestException(
            'Amount is required and must be greater than 0',
          );
        }

        if (inst.minInvest && dto.amount < inst.minInvest) {
          throw new BadRequestException(
            `Minimum investment amount is ₹${inst.minInvest}`,
          );
        }

        orderAmount = Math.round(dto.amount * 100) / 100;

        if (inst.assetClass === 'gold') {
          // For gold purchases, apply 3% GST: units = (amount / 1.03) / price, and return gstAmount
          const investPrincipal = dto.amount / 1.03;
          gstAmount = Math.round((dto.amount - investPrincipal) * 100) / 100;
          execQuantity =
            Math.round((investPrincipal / inst.price) * 1000000) / 1000000;
        } else {
          // MF and Silver
          execQuantity =
            Math.round((dto.amount / inst.price) * 1000000) / 1000000;
        }
      } else {
        // SELL for MF / Gold / Silver
        if (dto.quantity && dto.quantity > 0) {
          execQuantity = Math.round(dto.quantity * 1000000) / 1000000;
          orderAmount = Math.round(execQuantity * inst.price * 100) / 100;
        } else if (dto.amount && dto.amount > 0) {
          orderAmount = Math.round(dto.amount * 100) / 100;
          execQuantity =
            Math.round((dto.amount / inst.price) * 1000000) / 1000000;
        } else {
          throw new BadRequestException(
            'Quantity or amount is required to sell',
          );
        }
      }

      if (kind === 'LIMIT') {
        if (!dto.limitPrice || dto.limitPrice <= 0) {
          throw new BadRequestException(
            'limitPrice is required and must be > 0 for LIMIT orders',
          );
        }
      }
    }

    // 4. Execution determination
    let status: 'EXECUTED' | 'OPEN';
    let execPrice: number;

    if (kind === 'MARKET' || kind === 'LUMPSUM') {
      status = 'EXECUTED';
      execPrice = inst.price;
      if (inst.assetClass === 'stock') {
        orderAmount = Math.round(execQuantity * inst.price * 100) / 100;
      }
    } else {
      // LIMIT order evaluation
      const limitPrice = dto.limitPrice!;
      if (side === 'BUY') {
        if (inst.price <= limitPrice) {
          status = 'EXECUTED';
          execPrice = inst.price;
          if (inst.assetClass === 'stock') {
            orderAmount = Math.round(execQuantity * inst.price * 100) / 100;
          }
        } else {
          status = 'OPEN';
          execPrice = limitPrice;
        }
      } else {
        // LIMIT SELL
        if (inst.price >= limitPrice) {
          status = 'EXECUTED';
          execPrice = inst.price;
          if (inst.assetClass === 'stock') {
            orderAmount = Math.round(execQuantity * inst.price * 100) / 100;
          }
        } else {
          status = 'OPEN';
          execPrice = limitPrice;
        }
      }
    }

    // 5. Atomic Transaction: TradeOrder + Holding Update + Funding Transaction
    const resultOrder = await this.prisma.$transaction(async (tx) => {
      // SELL oversell validation
      if (side === 'SELL') {
        const holding = await tx.portfolioHolding.findUnique({
          where: {
            userId_instrumentId: {
              userId,
              instrumentId: inst.instrumentId,
            },
          },
        });

        if (!holding || holding.quantity < execQuantity) {
          throw new BadRequestException(
            `Insufficient holdings to sell: requested ${execQuantity}, available ${
              holding ? holding.quantity : 0
            }`,
          );
        }

        if (status === 'EXECUTED') {
          const remaining = holding.quantity - execQuantity;
          if (remaining <= 0.000001) {
            await tx.portfolioHolding.delete({
              where: { holdingId: holding.holdingId },
            });
          } else {
            await tx.portfolioHolding.update({
              where: { holdingId: holding.holdingId },
              data: {
                quantity: Math.round(remaining * 1000000) / 1000000,
              },
            });
          }
        }
      }

      // BUY holding upsert (Weighted Average Price)
      if (side === 'BUY' && status === 'EXECUTED') {
        const holding = await tx.portfolioHolding.findUnique({
          where: {
            userId_instrumentId: {
              userId,
              instrumentId: inst.instrumentId,
            },
          },
        });

        if (!holding) {
          await tx.portfolioHolding.create({
            data: {
              userId,
              instrumentId: inst.instrumentId,
              quantity: execQuantity,
              avgPrice: Math.round(execPrice * 100) / 100,
            },
          });
        } else {
          const currentTotalCost = holding.quantity * holding.avgPrice;
          const newCost = execQuantity * execPrice;
          const totalQty = holding.quantity + execQuantity;
          const newAvgPrice =
            Math.round(((currentTotalCost + newCost) / totalQty) * 100) / 100;

          await tx.portfolioHolding.update({
            where: { holdingId: holding.holdingId },
            data: {
              quantity: Math.round(totalQty * 1000000) / 1000000,
              avgPrice: newAvgPrice,
            },
          });
        }

        // Funding check & Transaction creation
        let targetCardId = dto.cardId;
        if (targetCardId) {
          const userCard = await tx.card.findFirst({
            where: { cardId: targetCardId, userId },
          });
          if (!userCard) {
            throw new BadRequestException(
              'Specified funding card does not belong to user',
            );
          }
        } else {
          const firstCard = await tx.card.findFirst({
            where: { userId },
            orderBy: { cardId: 'asc' },
          });
          if (!firstCard) {
            throw new BadRequestException(
              'User has no payment cards linked to fund this purchase',
            );
          }
          targetCardId = firstCard.cardId;
        }

        await tx.transaction.create({
          data: {
            cardId: targetCardId,
            amount: orderAmount,
            category: 'INVESTMENT',
            paymentRail: 'UPI',
            status: 'SUCCESS',
            txnTime: new Date(),
          },
        });
      }

      // Create the TradeOrder record
      return tx.tradeOrder.create({
        data: {
          userId,
          instrumentId: inst.instrumentId,
          side,
          kind,
          quantity: execQuantity,
          price: execPrice,
          limitPrice: kind === 'LIMIT' ? dto.limitPrice : null,
          amount: orderAmount,
          status,
        },
      });
    });

    return {
      orderId: resultOrder.orderId,
      userId: resultOrder.userId,
      instrumentId: resultOrder.instrumentId,
      instrumentName: inst.name,
      symbol: inst.symbol,
      side: resultOrder.side,
      kind: resultOrder.kind,
      quantity: resultOrder.quantity,
      price: resultOrder.price,
      limitPrice: resultOrder.limitPrice,
      amount: resultOrder.amount,
      status: resultOrder.status,
      createdAt: resultOrder.createdAt,
      ...(gstAmount !== undefined ? { gstAmount } : {}),
      simulated: true as const,
    };
  }

  /**
   * Retrieves order history for a user, sorted newest first, joined with instrument name.
   */
  async getOrders(
    userId: string,
    filter?: OrderFilterDto,
  ): Promise<TradeOrderResponse[]> {
    const orders = await this.prisma.tradeOrder.findMany({
      where: {
        userId,
        ...(filter?.status ? { status: filter.status.toUpperCase() } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: filter?.limit && filter.limit > 0 ? Number(filter.limit) : undefined,
      include: {
        instrument: {
          select: { name: true, symbol: true },
        },
      },
    });

    return orders.map((o) => ({
      orderId: o.orderId,
      userId: o.userId,
      instrumentId: o.instrumentId,
      instrumentName: o.instrument?.name || o.instrumentId,
      symbol: o.instrument?.symbol,
      side: o.side,
      kind: o.kind,
      quantity: o.quantity,
      price: o.price,
      limitPrice: o.limitPrice,
      amount: o.amount,
      status: o.status,
      createdAt: o.createdAt,
      simulated: true as const,
    }));
  }

  /**
   * Retrieves all holdings for a user with current market value, PnL and day changes.
   */
  async getHoldings(userId: string): Promise<PortfolioHoldingResponse[]> {
    const holdings = await this.prisma.portfolioHolding.findMany({
      where: { userId },
      include: { instrument: true },
      orderBy: { instrumentId: 'asc' },
    });

    const now = new Date();
    return holdings.map((h) => {
      const inst = h.instrument;
      const currentPrice = inst.price;
      const quantity = h.quantity;
      const avgPrice = h.avgPrice;
      const invested = Math.round(quantity * avgPrice * 100) / 100;
      const currentValue = Math.round(quantity * currentPrice * 100) / 100;
      const pnl = Math.round((currentValue - invested) * 100) / 100;
      const pnlPct =
        invested > 0
          ? Math.round(((currentValue - invested) / invested) * 10000) / 100
          : 0;
      const dayChange =
        inst.prevClose > 0
          ? Math.round(quantity * (currentPrice - inst.prevClose) * 100) / 100
          : 0;

      const instrumentResponse: InstrumentResponse = {
        ...inst,
        stale: isInstrumentStale(inst, now),
      };

      return {
        holdingId: h.holdingId,
        instrumentId: h.instrumentId,
        symbol: inst.symbol,
        name: inst.name,
        assetClass: inst.assetClass,
        category: inst.category,
        bucket: inst.bucket,
        quantity,
        avgPrice,
        price: currentPrice,
        currentValue,
        invested,
        pnl,
        pnlPct,
        dayChange,
        instrument: instrumentResponse,
      };
    });
  }

  /**
   * Calculates overall portfolio valuation, PnL, XIRR, and asset allocation across buckets.
   */
  async getSummary(userId: string): Promise<PortfolioSummaryResponse> {
    const holdings = await this.getHoldings(userId);

    let totalInvested = 0;
    let totalCurrentValue = 0;
    let totalDayChange = 0;

    const bucketValues: Record<'EQUITY' | 'DEBT' | 'COMMODITY', number> = {
      EQUITY: 0,
      DEBT: 0,
      COMMODITY: 0,
    };

    let oldestLastUpdated: Date | null = null;
    let isAnyStale = false;

    for (const h of holdings) {
      totalInvested += h.invested;
      totalCurrentValue += h.currentValue;
      totalDayChange += h.dayChange;

      const bucket = (h.bucket || 'EQUITY').toUpperCase() as
        | 'EQUITY'
        | 'DEBT'
        | 'COMMODITY';
      if (bucketValues[bucket] !== undefined) {
        bucketValues[bucket] += h.currentValue;
      } else {
        bucketValues.EQUITY += h.currentValue;
      }

      if (h.instrument.lastUpdated) {
        const lu = new Date(h.instrument.lastUpdated);
        if (!oldestLastUpdated || lu < oldestLastUpdated) {
          oldestLastUpdated = lu;
        }
      }

      if (h.instrument.stale) {
        isAnyStale = true;
      }
    }

    totalInvested = Math.round(totalInvested * 100) / 100;
    totalCurrentValue = Math.round(totalCurrentValue * 100) / 100;
    totalDayChange = Math.round(totalDayChange * 100) / 100;
    const totalPnl = Math.round((totalCurrentValue - totalInvested) * 100) / 100;
    const totalPnlPct =
      totalInvested > 0
        ? Math.round(((totalCurrentValue - totalInvested) / totalInvested) * 10000) /
          100
        : 0;

    const computeBucket = (val: number): BucketAllocation => ({
      value: Math.round(val * 100) / 100,
      pct:
        totalCurrentValue > 0
          ? Math.round((val / totalCurrentValue) * 10000) / 100
          : 0,
    });

    const allocation = {
      EQUITY: computeBucket(bucketValues.EQUITY),
      DEBT: computeBucket(bucketValues.DEBT),
      COMMODITY: computeBucket(bucketValues.COMMODITY),
    };

    // Build cash flows for XIRR from executed orders + final positive flow today
    const executedOrders = await this.prisma.tradeOrder.findMany({
      where: { userId, status: 'EXECUTED' },
      orderBy: { createdAt: 'asc' },
    });

    const cashFlows: CashFlow[] = executedOrders.map((o) => ({
      date: o.createdAt,
      amount: o.side === 'BUY' ? -o.amount : o.amount,
    }));

    if (totalCurrentValue > 0) {
      cashFlows.push({
        date: new Date(),
        amount: totalCurrentValue,
      });
    }

    const calculatedXirr = xirr(cashFlows);

    return {
      currentValue: totalCurrentValue,
      invested: totalInvested,
      pnl: totalPnl,
      pnlPct: totalPnlPct,
      dayChange: totalDayChange,
      xirr: calculatedXirr,
      allocation,
      asOf: oldestLastUpdated,
      stale: isAnyStale,
    };
  }
}
