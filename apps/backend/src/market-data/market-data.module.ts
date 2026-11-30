import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from '../prisma/prisma.module';
import { MarketDataService } from './market-data.service';
import { YahooProvider } from './providers/yahoo.provider';
import { AmfiProvider } from './providers/amfi.provider';

@Module({
  imports: [ScheduleModule.forRoot(), PrismaModule],
  providers: [MarketDataService, YahooProvider, AmfiProvider],
  exports: [MarketDataService, YahooProvider, AmfiProvider],
})
export class MarketDataModule {}
