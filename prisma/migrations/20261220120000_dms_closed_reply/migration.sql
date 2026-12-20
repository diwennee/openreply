-- Additive only: campaigns without DMs-closed replies behave as before.
ALTER TYPE "DmStatus" ADD VALUE 'DMS_CLOSED';
ALTER TABLE "Automation" ADD COLUMN "dmClosedReplyMessages" TEXT[] NOT NULL DEFAULT '{}';
