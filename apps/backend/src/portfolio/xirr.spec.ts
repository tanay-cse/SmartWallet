import { xirr } from './xirr.util';

describe('XIRR Utility Tests', () => {
  it('calculates ~10% for -1000 on 2025-01-01 and +1100 on 2026-01-01', () => {
    const flows = [
      { date: new Date('2025-01-01T00:00:00Z'), amount: -1000 },
      { date: new Date('2026-01-01T00:00:00Z'), amount: 1100 },
    ];
    const result = xirr(flows);
    expect(result).not.toBeNull();
    // 10% annual return -> 0.10
    expect(result).toBeCloseTo(0.1, 2);
  });

  it('calculates ~25% for -1000 and +1250 over 1 year', () => {
    const flows = [
      { date: new Date('2024-01-01T00:00:00Z'), amount: -1000 },
      { date: new Date('2025-01-01T00:00:00Z'), amount: 1250 },
    ];
    const result = xirr(flows);
    expect(result).not.toBeNull();
    expect(result).toBeCloseTo(0.25, 2);
  });

  it('handles multiple cash flows (SIP scenario)', () => {
    const flows = [
      { date: new Date('2024-01-01T00:00:00Z'), amount: -1000 },
      { date: new Date('2024-07-01T00:00:00Z'), amount: -1000 },
      { date: new Date('2025-01-01T00:00:00Z'), amount: 2200 },
    ];
    const result = xirr(flows);
    expect(result).not.toBeNull();
    expect(result!).toBeGreaterThan(0.1);
  });

  describe('Null Cases', () => {
    it('returns null if there are fewer than two flows', () => {
      expect(xirr([])).toBeNull();
      expect(
        xirr([{ date: new Date('2025-01-01T00:00:00Z'), amount: -1000 }]),
      ).toBeNull();
    });

    it('returns null if all flows are positive', () => {
      const flows = [
        { date: new Date('2025-01-01T00:00:00Z'), amount: 1000 },
        { date: new Date('2025-06-01T00:00:00Z'), amount: 500 },
      ];
      expect(xirr(flows)).toBeNull();
    });

    it('returns null if all flows are negative', () => {
      const flows = [
        { date: new Date('2025-01-01T00:00:00Z'), amount: -1000 },
        { date: new Date('2025-06-01T00:00:00Z'), amount: -500 },
      ];
      expect(xirr(flows)).toBeNull();
    });

    it('returns null if the span between earliest and latest flow is under one day', () => {
      const base = new Date('2025-01-01T10:00:00Z').getTime();
      const flows = [
        { date: new Date(base), amount: -1000 },
        { date: new Date(base + 4 * 60 * 60 * 1000), amount: 1050 }, // 4 hours later
      ];
      expect(xirr(flows)).toBeNull();
    });
  });
});
