-- DropForeignKey
ALTER TABLE "trade_orders" DROP CONSTRAINT "trade_orders_holding_id_fkey";

-- AlterTable
ALTER TABLE "portfolio_holdings" DROP COLUMN "asset_type",
DROP COLUMN "qty",
ADD COLUMN     "instrument_id" TEXT NOT NULL,
ADD COLUMN     "quantity" DOUBLE PRECISION NOT NULL;

-- AlterTable
ALTER TABLE "trade_orders" DROP COLUMN "holding_id",
DROP COLUMN "qty",
ADD COLUMN     "amount" DOUBLE PRECISION NOT NULL,
ADD COLUMN     "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "instrument_id" TEXT NOT NULL,
ADD COLUMN     "kind" TEXT NOT NULL,
ADD COLUMN     "limit_price" DOUBLE PRECISION,
ADD COLUMN     "price" DOUBLE PRECISION NOT NULL,
ADD COLUMN     "quantity" DOUBLE PRECISION NOT NULL,
ADD COLUMN     "user_id" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "instruments" (
    "instrument_id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "asset_class" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "prev_close" DOUBLE PRECISION NOT NULL,
    "day_change_pct" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "about" TEXT,
    "expense_ratio" DOUBLE PRECISION,
    "risk_level" TEXT,
    "min_invest" DOUBLE PRECISION,
    "provider" TEXT NOT NULL,
    "provider_symbol" TEXT NOT NULL,
    "last_updated" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "instruments_pkey" PRIMARY KEY ("instrument_id")
);

-- CreateTable
CREATE TABLE "sips" (
    "sip_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "instrument_id" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "day_of_month" INTEGER NOT NULL,
    "installments_paid" INTEGER NOT NULL DEFAULT 1,
    "last_executed_at" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sips_pkey" PRIMARY KEY ("sip_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "portfolio_holdings_user_id_instrument_id_key" ON "portfolio_holdings"("user_id", "instrument_id");

-- AddForeignKey
ALTER TABLE "portfolio_holdings" ADD CONSTRAINT "portfolio_holdings_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("instrument_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_orders" ADD CONSTRAINT "trade_orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_orders" ADD CONSTRAINT "trade_orders_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("instrument_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sips" ADD CONSTRAINT "sips_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sips" ADD CONSTRAINT "sips_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("instrument_id") ON DELETE CASCADE ON UPDATE CASCADE;
