import {
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PortfolioService, matchOpenOrders } from './portfolio.service';
import { PrismaService } from '../prisma/prisma.service';

describe('PortfolioOrders - Unit Tests (B4)', () => {
  let service: PortfolioService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      user: {
        findUnique: jest.fn(),
      },
      instrument: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
      },
      card: {
        findFirst: jest.fn(),
      },
      portfolioHolding: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      tradeOrder: {
        create: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      transaction: {
        create: jest.fn(),
      },
      // Mock $transaction to run the callback with tx=mockPrisma
      $transaction: jest.fn((callback) => callback(mockPrisma)),
    };

    service = new PortfolioService(mockPrisma as PrismaService);
  });

  describe('KYC rejection', () => {
    it('throws ForbiddenException if user kycStatus is not verified', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        userId: 'u1',
        kycStatus: 'pending',
      });

      await expect(
        service.createOrder('u1', {
          instrumentId: 'TCS',
          side: 'BUY',
          kind: 'MARKET',
          quantity: 2,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws ForbiddenException if user is not found', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.createOrder('u1', {
          instrumentId: 'TCS',
          side: 'BUY',
          kind: 'MARKET',
          quantity: 2,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Gold GST math and stock integer validation', () => {
    beforeEach(() => {
      mockPrisma.user.findUnique.mockResolvedValue({
        userId: 'u1',
        kycStatus: 'verified',
      });
      mockPrisma.card.findFirst.mockResolvedValue({
        cardId: 'card-1',
        userId: 'u1',
      });
    });

    it('applies 3% GST on gold purchase: units = (amount / 1.03) / price', async () => {
      mockPrisma.instrument.findUnique.mockResolvedValue({
        instrumentId: 'GOLD_24K',
        symbol: 'GOLD24K',
        name: '24K Digital Gold',
        assetClass: 'gold',
        price: 7000,
        minInvest: 100,
        isActive: true,
      });

      mockPrisma.portfolioHolding.findUnique.mockResolvedValue(null);
      mockPrisma.tradeOrder.create.mockImplementation(({ data }) => ({
        orderId: 'ord-gold-1',
        createdAt: new Date(),
        ...data,
      }));

      // Invest ₹10,300: 10,300 / 1.03 = ₹10,000 principal, ₹300 GST
      // Units = 10,000 / 7,000 = 1.428571 grams
      const res = await service.createOrder('u1', {
        instrumentId: 'GOLD_24K',
        side: 'BUY',
        kind: 'MARKET',
        amount: 10300,
      });

      expect(res.simulated).toBe(true);
      expect(res.gstAmount).toBe(300);
      expect(res.quantity).toBeCloseTo(1.428571, 4);
      expect(res.amount).toBe(10300);
      expect(res.status).toBe('EXECUTED');

      // Verify transaction created for ₹10,300
      expect(mockPrisma.transaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            cardId: 'card-1',
            amount: 10300,
            category: 'INVESTMENT',
            paymentRail: 'UPI',
            status: 'SUCCESS',
          }),
        }),
      );
    });

    it('rejects non-integer stock quantities', async () => {
      mockPrisma.instrument.findUnique.mockResolvedValue({
        instrumentId: 'TCS',
        symbol: 'TCS',
        name: 'Tata Consultancy Services',
        assetClass: 'stock',
        price: 3500,
        isActive: true,
      });

      await expect(
        service.createOrder('u1', {
          instrumentId: 'TCS',
          side: 'BUY',
          kind: 'MARKET',
          quantity: 2.5,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('Oversell rejection and holding deletion at zero', () => {
    beforeEach(() => {
      mockPrisma.user.findUnique.mockResolvedValue({
        userId: 'u1',
        kycStatus: 'VERIFIED',
      });
      mockPrisma.instrument.findUnique.mockResolvedValue({
        instrumentId: 'INFY',
        symbol: 'INFY',
        name: 'Infosys Ltd',
        assetClass: 'stock',
        price: 1800,
        isActive: true,
      });
    });

    it('rejects SELL when requested quantity exceeds user holding', async () => {
      mockPrisma.portfolioHolding.findUnique.mockResolvedValue({
        holdingId: 'h-1',
        userId: 'u1',
        instrumentId: 'INFY',
        quantity: 5,
        avgPrice: 1750,
      });

      await expect(
        service.createOrder('u1', {
          instrumentId: 'INFY',
          side: 'SELL',
          kind: 'MARKET',
          quantity: 10,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('deletes holding when selling exact total holding quantity', async () => {
      mockPrisma.portfolioHolding.findUnique.mockResolvedValue({
        holdingId: 'h-1',
        userId: 'u1',
        instrumentId: 'INFY',
        quantity: 5,
        avgPrice: 1750,
      });

      mockPrisma.tradeOrder.create.mockImplementation(({ data }) => ({
        orderId: 'ord-sell-1',
        createdAt: new Date(),
        ...data,
      }));

      const res = await service.createOrder('u1', {
        instrumentId: 'INFY',
        side: 'SELL',
        kind: 'MARKET',
        quantity: 5,
      });

      expect(res.status).toBe('EXECUTED');
      expect(mockPrisma.portfolioHolding.delete).toHaveBeenCalledWith({
        where: { holdingId: 'h-1' },
      });
    });

    it('reduces holding quantity when selling partial holding', async () => {
      mockPrisma.portfolioHolding.findUnique.mockResolvedValue({
        holdingId: 'h-1',
        userId: 'u1',
        instrumentId: 'INFY',
        quantity: 10,
        avgPrice: 1750,
      });

      mockPrisma.tradeOrder.create.mockImplementation(({ data }) => ({
        orderId: 'ord-sell-2',
        createdAt: new Date(),
        ...data,
      }));

      await service.createOrder('u1', {
        instrumentId: 'INFY',
        side: 'SELL',
        kind: 'MARKET',
        quantity: 4,
      });

      expect(mockPrisma.portfolioHolding.update).toHaveBeenCalledWith({
        where: { holdingId: 'h-1' },
        data: { quantity: 6 },
      });
    });
  });

  describe('Weighted average price on BUY', () => {
    beforeEach(() => {
      mockPrisma.user.findUnique.mockResolvedValue({
        userId: 'u1',
        kycStatus: 'verified',
      });
      mockPrisma.card.findFirst.mockResolvedValue({
        cardId: 'card-1',
        userId: 'u1',
      });
      mockPrisma.instrument.findUnique.mockResolvedValue({
        instrumentId: 'RELIANCE',
        symbol: 'RELIANCE',
        name: 'Reliance Industries',
        assetClass: 'stock',
        price: 3000,
        isActive: true,
      });
      mockPrisma.tradeOrder.create.mockImplementation(({ data }) => ({
        orderId: 'ord-rel-1',
        createdAt: new Date(),
        ...data,
      }));
    });

    it('computes correct weighted average price when accumulating holding', async () => {
      // Existing holding: 10 shares @ ₹2,000 (Cost = 20,000)
      mockPrisma.portfolioHolding.findUnique.mockResolvedValue({
        holdingId: 'h-rel',
        userId: 'u1',
        instrumentId: 'RELIANCE',
        quantity: 10,
        avgPrice: 2000,
      });

      // Buy 10 new shares @ ₹3,000 (Cost = 30,000)
      // Total Qty = 20, Total Cost = 50,000 -> Weighted Avg = ₹2,500
      await service.createOrder('u1', {
        instrumentId: 'RELIANCE',
        side: 'BUY',
        kind: 'MARKET',
        quantity: 10,
      });

      expect(mockPrisma.portfolioHolding.update).toHaveBeenCalledWith({
        where: { holdingId: 'h-rel' },
        data: {
          quantity: 20,
          avgPrice: 2500,
        },
      });
    });
  });

  describe('Limit orders and matchOpenOrders (OPEN -> EXECUTED)', () => {
    beforeEach(() => {
      mockPrisma.user.findUnique.mockResolvedValue({
        userId: 'u1',
        kycStatus: 'verified',
      });
      mockPrisma.card.findFirst.mockResolvedValue({
        cardId: 'card-1',
        userId: 'u1',
      });
    });

    it('creates LIMIT BUY as OPEN when current price is above limitPrice', async () => {
      mockPrisma.instrument.findUnique.mockResolvedValue({
        instrumentId: 'TCS',
        symbol: 'TCS',
        name: 'Tata Consultancy Services',
        assetClass: 'stock',
        price: 3800,
        isActive: true,
      });

      mockPrisma.tradeOrder.create.mockImplementation(({ data }) => ({
        orderId: 'ord-limit-1',
        createdAt: new Date(),
        ...data,
      }));

      // Price is 3800, limitPrice is 3500 -> condition not met yet, saved as OPEN
      const res = await service.createOrder('u1', {
        instrumentId: 'TCS',
        side: 'BUY',
        kind: 'LIMIT',
        quantity: 2,
        limitPrice: 3500,
      });

      expect(res.status).toBe('OPEN');
      expect(mockPrisma.transaction.create).not.toHaveBeenCalled();
      expect(mockPrisma.portfolioHolding.create).not.toHaveBeenCalled();
    });

    it('matchOpenOrders executes OPEN limit BUY when market price drops to limitPrice', async () => {
      const openOrder = {
        orderId: 'ord-limit-1',
        userId: 'u1',
        instrumentId: 'TCS',
        side: 'BUY',
        kind: 'LIMIT',
        quantity: 2,
        amount: 7000,
        limitPrice: 3500,
        status: 'OPEN',
        instrument: {
          instrumentId: 'TCS',
          price: 3450, // Dropped below limitPrice (3500)
        },
      };

      mockPrisma.tradeOrder.findMany.mockResolvedValue([openOrder]);
      mockPrisma.tradeOrder.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.portfolioHolding.findUnique.mockResolvedValue(null);

      const matchedCount = await matchOpenOrders(mockPrisma as PrismaService);

      expect(matchedCount).toBe(1);
      // Order status updated conditionally to EXECUTED with current price via updateMany
      expect(mockPrisma.tradeOrder.updateMany).toHaveBeenCalledWith({
        where: { orderId: 'ord-limit-1', status: 'OPEN' },
        data: {
          status: 'EXECUTED',
          price: 3450,
        },
      });

      // Holding created
      expect(mockPrisma.portfolioHolding.create).toHaveBeenCalledWith({
        data: {
          userId: 'u1',
          instrumentId: 'TCS',
          quantity: 2,
          avgPrice: 3450,
        },
      });

      // Transaction recorded
      expect(mockPrisma.transaction.create).toHaveBeenCalledWith({
        data: {
          cardId: 'card-1',
          amount: 7000,
          category: 'INVESTMENT',
          paymentRail: 'UPI',
          status: 'SUCCESS',
          txnTime: expect.any(Date),
        },
      });
    });

    it('executes exactly once when matchOpenOrders runs twice concurrently', async () => {
      const openOrder = {
        orderId: 'ord-concurrent-1',
        userId: 'u1',
        instrumentId: 'TCS',
        side: 'BUY',
        kind: 'LIMIT',
        quantity: 1,
        amount: 3500,
        limitPrice: 3500,
        status: 'OPEN',
        instrument: {
          instrumentId: 'TCS',
          price: 3400,
        },
      };

      mockPrisma.tradeOrder.findMany.mockResolvedValue([openOrder]);
      mockPrisma.portfolioHolding.findUnique.mockResolvedValue(null);

      // Simulate atomic row lock / condition: first call returns count=1, second returns count=0
      let callCount = 0;
      mockPrisma.tradeOrder.updateMany.mockImplementation(() => {
        callCount++;
        return Promise.resolve({ count: callCount === 1 ? 1 : 0 });
      });

      // Run both concurrently
      const [res1, res2] = await Promise.all([
        matchOpenOrders(mockPrisma as PrismaService),
        matchOpenOrders(mockPrisma as PrismaService),
      ]);

      // Total executed across both runs is exactly 1
      expect(res1 + res2).toBe(1);

      // Funding transaction was created exactly once
      expect(mockPrisma.transaction.create).toHaveBeenCalledTimes(1);

      // Holding was created exactly once
      expect(mockPrisma.portfolioHolding.create).toHaveBeenCalledTimes(1);
    });

    it('cancels OPEN SELL order if user holding is insufficient at execution time', async () => {
      const openSellOrder = {
        orderId: 'ord-sell-insufficient',
        userId: 'u1',
        instrumentId: 'TCS',
        side: 'SELL',
        kind: 'LIMIT',
        quantity: 5,
        amount: 18000,
        limitPrice: 3600,
        status: 'OPEN',
        instrument: {
          instrumentId: 'TCS',
          price: 3700, // Price condition met (>= 3600)
        },
      };

      mockPrisma.tradeOrder.findMany.mockResolvedValue([openSellOrder]);
      // But user has sold or transferred holdings in the meantime (only 2 left)
      mockPrisma.portfolioHolding.findUnique.mockResolvedValue({
        holdingId: 'h-1',
        userId: 'u1',
        instrumentId: 'TCS',
        quantity: 2,
        avgPrice: 3200,
      });

      const matchedCount = await matchOpenOrders(mockPrisma as PrismaService);

      // Should not be executed
      expect(matchedCount).toBe(0);

      // Should cancel the order
      expect(mockPrisma.tradeOrder.updateMany).toHaveBeenCalledWith({
        where: { orderId: 'ord-sell-insufficient', status: 'OPEN' },
        data: { status: 'CANCELLED' },
      });

      // Holding should NOT be deleted or reduced
      expect(mockPrisma.portfolioHolding.delete).not.toHaveBeenCalled();
      expect(mockPrisma.portfolioHolding.update).not.toHaveBeenCalled();
    });
  });
});
