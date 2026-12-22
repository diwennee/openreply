-- Additive only: existing campaigns keep the environment's re-check delays and reply.
ALTER TABLE "Automation" ADD COLUMN "followRecheckDelaysMs" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
ALTER TABLE "Automation" ADD COLUMN "followRecheckAckMessage" TEXT;
