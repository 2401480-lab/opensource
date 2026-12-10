-- 회비 계좌 (fund bank account): additive only. Nullable columns and a new activity type; no existing data changes.
-- AlterEnum
ALTER TYPE "ActivityType" ADD VALUE 'UPDATE_FUND_ACCOUNT';

-- AlterTable
ALTER TABLE "Group" ADD COLUMN     "fundAccountHolder" TEXT,
ADD COLUMN     "fundAccountNumber" TEXT,
ADD COLUMN     "fundBankName" TEXT;
