import { Module } from '@nestjs/common';
import { PortfolioController } from './portfolio.controller';
import { PortfolioService } from './portfolio.service';
import { PortfolioInstrumentsService } from './portfolio-instruments.service';

/** Portfolio / Trade Service — portfolio valuation, market instruments, and trade orders */
@Module({
  controllers: [PortfolioController],
  providers: [PortfolioService, PortfolioInstrumentsService],
  exports: [PortfolioService, PortfolioInstrumentsService],
})
export class PortfolioModule {}
