/**
 * Checks whether NSE market is currently open.
 * NSE operating hours: Monday through Friday, 09:15 to 15:30 IST.
 */
export function isMarketOpen(date: Date = new Date()): boolean {
  // Convert date to IST (UTC + 5:30)
  const utcMillis = date.getTime() + date.getTimezoneOffset() * 60000;
  const istMillis = utcMillis + 5.5 * 3600000;
  const istDate = new Date(istMillis);

  const day = istDate.getDay(); // 0 is Sunday, 6 is Saturday
  if (day === 0 || day === 6) {
    return false;
  }

  const hours = istDate.getHours();
  const minutes = istDate.getMinutes();
  const totalMinutes = hours * 60 + minutes;

  const openMinutes = 9 * 60 + 15; // 09:15 IST
  const closeMinutes = 15 * 60 + 30; // 15:30 IST

  return totalMinutes >= openMinutes && totalMinutes <= closeMinutes;
}

/**
 * Calculates derived spot price in INR per gram:
 * Formula: (USD/oz * USDINR) / 31.1035
 */
export function calculateDerivedMetalPrice(
  usdPricePerOz: number,
  usdInrRate: number,
): number {
  if (!usdPricePerOz || !usdInrRate || usdPricePerOz <= 0 || usdInrRate <= 0) {
    return 0;
  }
  const rawPrice = (usdPricePerOz * usdInrRate) / 31.1035;
  return Math.round(rawPrice * 100) / 100;
}

/**
 * Applies a realistic mean-reverting random walk for mock market simulation.
 * Uses ₹0.05 tick size for Indian equities.
 */
export function applyRandomWalk(
  currentPrice: number,
  basePrice: number,
  prevClose: number,
  assetClass: string,
): { price: number; dayChangePct: number } {
  if (assetClass === 'mf') {
    const dayChangePct =
      prevClose > 0 ? ((currentPrice - prevClose) / prevClose) * 100 : 0;
    return {
      price: currentPrice,
      dayChangePct: Math.round(dayChangePct * 100) / 100,
    };
  }

  const vol = assetClass === 'stock' ? 0.001 : 0.0004;
  let next = currentPrice * (1 + (Math.random() - 0.5) * 2 * vol);
  // Mean reversion to anchor base price
  next += (basePrice - next) * 0.05;

  if (assetClass === 'stock') {
    // NSE tick size ₹0.05
    next = Math.round(next * 20) / 20;
  } else {
    next = Math.round(next * 100) / 100;
  }

  const dayChangePct =
    prevClose > 0 ? ((next - prevClose) / prevClose) * 100 : 0;
  return {
    price: next,
    dayChangePct: Math.round(dayChangePct * 100) / 100,
  };
}
