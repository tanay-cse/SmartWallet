import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🔍 Checking database counts & status...');
  const users = await prisma.user.count();
  const cards = await prisma.card.count();
  const transactions = await prisma.transaction.count();
  const holdings = await prisma.portfolioHolding.count();
  const orders = await prisma.tradeOrder.count();
  const sips = await prisma.sip.count();
  const instruments = await prisma.instrument.count();

  console.log(`- Users: ${users}`);
  console.log(`- Cards: ${cards}`);
  console.log(`- Transactions: ${transactions}`);
  console.log(`- Portfolio Holdings: ${holdings}`);
  console.log(`- Trade Orders: ${orders}`);
  console.log(`- Sips: ${sips}`);
  console.log(`- Instruments: ${instruments}`);

  if (instruments > 0) {
    const sample = await prisma.instrument.findMany({
      select: {
        instrumentId: true,
        name: true,
        assetClass: true,
        bucket: true,
        price: true,
        provider: true,
        providerSymbol: true,
      },
      orderBy: { assetClass: 'asc' },
    });
    console.log('\n📋 Sample Instruments:');
    console.table(sample);
  }
}

main()
  .catch((e) => {
    console.error('Check DB failed:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
