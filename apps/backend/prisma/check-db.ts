import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🔍 Checking database counts & status...');
  const users = await prisma.user.count();
  const cards = await prisma.card.count();
  const transactions = await prisma.transaction.count();
  const holdings = await prisma.portfolioHolding.count();
  const orders = await prisma.tradeOrder.count();

  console.log(`- Users: ${users}`);
  console.log(`- Cards: ${cards}`);
  console.log(`- Transactions: ${transactions}`);
  console.log(`- Portfolio Holdings: ${holdings}`);
  console.log(`- Trade Orders: ${orders}`);

  // If instruments table exists after B1, print its count
  if ('instrument' in prisma) {
    const instruments = await (prisma as any).instrument.count();
    console.log(`- Instruments: ${instruments}`);
  }
}

main()
  .catch((e) => {
    console.error('Check DB failed:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
