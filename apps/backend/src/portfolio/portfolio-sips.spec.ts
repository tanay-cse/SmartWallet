import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PortfolioService } from './portfolio.service';
import { PrismaService } from '../prisma/prisma.service';

describe('PortfolioSips - Unit Tests (B6)', () => {
  let service: PortfolioService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      sip: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      instrument: {
        findUnique: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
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
      },
      transaction: {
        create: jest.fn(),
      },
      $transaction: jest.fn((callback) => callback(mockPrisma)),
    };

    service = new PortfolioService(mockPrisma as PrismaService);
  });

  describe('SIP Creation and Validations', () => {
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

    it('rejects non-mutual-fund instruments for SIP', async () => {
      mockPrisma.instrument.findUnique.mockResolvedValue({
        instrumentId: 'TCS',
        assetClass: 'stock',
        isActive: true,
      });

      await expect(
        service.createSip('u1', {
          instrumentId: 'TCS',
          amount: 2000,
          dayOfMonth: 10,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects dayOfMonth outside 1–28', async () => {
      mockPrisma.instrument.findUnique.mockResolvedValue({
        instrumentId: 'PPFAS_FLEXI',
        assetClass: 'mf',
        isActive: true,
        minInvest: 500,
      });

      await expect(
        service.createSip('u1', {
          instrumentId: 'PPFAS_FLEXI',
          amount: 1000,
          dayOfMonth: 0,
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createSip('u1', {
          instrumentId: 'PPFAS_FLEXI',
          amount: 1000,
          dayOfMonth: 29,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects amount less than minInvest', async () => {
      mockPrisma.instrument.findUnique.mockResolvedValue({
        instrumentId: 'PPFAS_FLEXI',
        assetClass: 'mf',
        isActive: true,
        minInvest: 1000,
      });

      await expect(
        service.createSip('u1', {
          instrumentId: 'PPFAS_FLEXI',
          amount: 500,
          dayOfMonth: 15,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('places first instalment and creates SIP with installmentsPaid=1 on valid input', async () => {
      mockPrisma.instrument.findUnique.mockResolvedValue({
        instrumentId: 'PPFAS_FLEXI',
        name: 'Parag Parikh Flexi Cap Fund',
        symbol: 'PPFAS',
        assetClass: 'mf',
        price: 100,
        isActive: true,
        minInvest: 500,
      });

      mockPrisma.tradeOrder.create.mockImplementation(({ data }) => ({
        orderId: 'ord-sip-1',
        ...data,
      }));

      mockPrisma.sip.create.mockImplementation(({ data }) => ({
        sipId: 'sip-1',
        createdAt: new Date(),
        ...data,
      }));

      const sip = await service.createSip('u1', {
        instrumentId: 'PPFAS_FLEXI',
        amount: 2000,
        dayOfMonth: 10,
      });

      expect(sip.sipId).toBe('sip-1');
      expect(sip.amount).toBe(2000);
      expect(sip.dayOfMonth).toBe(10);
      expect(sip.installmentsPaid).toBe(1);
      expect(sip.status).toBe('ACTIVE');
      expect(sip.lastExecutedAt).toBeInstanceOf(Date);

      // Verify funding transaction was created for the first installment
      expect(mockPrisma.transaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            amount: 2000,
            category: 'INVESTMENT',
            status: 'SUCCESS',
          }),
        }),
      );
    });
  });

  describe('SIP Status Updates (PATCH)', () => {
    it('throws 403 Forbidden if non-owner attempts to update status', async () => {
      mockPrisma.sip.findUnique.mockResolvedValue({
        sipId: 'sip-1',
        userId: 'u1',
        status: 'ACTIVE',
      });

      await expect(
        service.updateSipStatus('other_user', 'sip-1', 'PAUSED'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws 404 NotFound if SIP does not exist', async () => {
      mockPrisma.sip.findUnique.mockResolvedValue(null);

      await expect(
        service.updateSipStatus('u1', 'nonexistent', 'PAUSED'),
      ).rejects.toThrow(NotFoundException);
    });

    it('updates status to PAUSED or CANCELLED when owner requests it', async () => {
      mockPrisma.sip.findUnique.mockResolvedValue({
        sipId: 'sip-1',
        userId: 'u1',
        status: 'ACTIVE',
        amount: 1000,
        dayOfMonth: 5,
        installmentsPaid: 1,
        lastExecutedAt: new Date(),
        createdAt: new Date(),
      });

      mockPrisma.sip.update.mockResolvedValue({
        sipId: 'sip-1',
        userId: 'u1',
        status: 'PAUSED',
        amount: 1000,
        dayOfMonth: 5,
        installmentsPaid: 1,
        lastExecutedAt: new Date(),
        createdAt: new Date(),
      });

      const updated = await service.updateSipStatus('u1', 'sip-1', 'PAUSED');
      expect(updated.status).toBe('PAUSED');
      expect(mockPrisma.sip.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { sipId: 'sip-1' },
          data: { status: 'PAUSED' },
        }),
      );
    });
  });

  describe('Due-Date Matching, Idempotency, and Skipping PAUSED SIPs', () => {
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
        instrumentId: 'HDFC_TOP100',
        name: 'HDFC Top 100 Fund',
        symbol: 'HDFC100',
        assetClass: 'mf',
        price: 50,
        isActive: true,
      });
      mockPrisma.tradeOrder.create.mockImplementation(({ data }) => ({
        orderId: 'ord-sip-exec',
        ...data,
      }));
    });

    it('matches SIPs due on target date dayOfMonth', async () => {
      // Target date: 15th of June 2026
      const targetDate = new Date('2026-06-15T09:30:00+05:30');

      const dueSip = {
        sipId: 'sip-due',
        userId: 'u1',
        instrumentId: 'HDFC_TOP100',
        amount: 1500,
        dayOfMonth: 15,
        installmentsPaid: 1,
        lastExecutedAt: new Date('2026-05-15T09:30:00+05:30'), // Executed last month
        status: 'ACTIVE',
      };

      mockPrisma.sip.findMany.mockResolvedValue([dueSip]);

      const res = await service.executeDueSips(targetDate);
      expect(res.processed).toBe(1);
      expect(res.executed).toBe(1);
      expect(res.skipped).toBe(0);

      // Verified order placed
      expect(mockPrisma.tradeOrder.create).toHaveBeenCalled();

      // Verified installmentsPaid incremented
      expect(mockPrisma.sip.update).toHaveBeenCalledWith({
        where: { sipId: 'sip-due' },
        data: {
          installmentsPaid: { increment: 1 },
          lastExecutedAt: targetDate,
        },
      });
    });

    it('is idempotent: skips SIP if already executed this month', async () => {
      const targetDate = new Date('2026-06-15T09:30:00+05:30');

      const alreadyExecutedSip = {
        sipId: 'sip-done',
        userId: 'u1',
        instrumentId: 'HDFC_TOP100',
        amount: 1500,
        dayOfMonth: 15,
        installmentsPaid: 2,
        // Already executed earlier today (or this month in June 2026)
        lastExecutedAt: new Date('2026-06-15T09:30:00+05:30'),
        status: 'ACTIVE',
      };

      mockPrisma.sip.findMany.mockResolvedValue([alreadyExecutedSip]);

      const res = await service.executeDueSips(targetDate);
      expect(res.processed).toBe(1);
      expect(res.executed).toBe(0);
      expect(res.skipped).toBe(1);

      expect(mockPrisma.tradeOrder.create).not.toHaveBeenCalled();
      expect(mockPrisma.sip.update).not.toHaveBeenCalled();
    });

    it('skips PAUSED and CANCELLED SIPs', async () => {
      // Query filter specifically enforces status: 'ACTIVE'
      const targetDate = new Date('2026-06-15T09:30:00+05:30');

      // If no active SIPs are due
      mockPrisma.sip.findMany.mockResolvedValue([]);

      const res = await service.executeDueSips(targetDate);
      expect(res.processed).toBe(0);
      expect(res.executed).toBe(0);
      expect(res.skipped).toBe(0);

      // Verify that findMany was queried with status: 'ACTIVE'
      expect(mockPrisma.sip.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'ACTIVE',
            dayOfMonth: 15,
          }),
        }),
      );
    });
  });
});
