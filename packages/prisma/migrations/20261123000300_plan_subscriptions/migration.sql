-- CreateEnum
CREATE TYPE "PlanTier" AS ENUM ('PERSONAL', 'TEAM');

-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELED');

-- CreateEnum
CREATE TYPE "PlanInterval" AS ENUM ('MONTH', 'YEAR');

-- CreateTable
CREATE TABLE "PlanSubscription" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER,
    "teamId" INTEGER,
    "tier" "PlanTier" NOT NULL,
    "status" "PlanStatus" NOT NULL,
    "interval" "PlanInterval",
    "seats" INTEGER NOT NULL DEFAULT 1,
    "trialEndsAt" TIMESTAMP(3),
    "currentPeriodEnd" TIMESTAMP(3),
    "stripeCustomerId" TEXT,
    "stripeSubscriptionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlanSubscription_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PlanSubscription_owner_check" CHECK (("userId" IS NULL) <> ("teamId" IS NULL))
);

-- CreateIndex
CREATE UNIQUE INDEX "PlanSubscription_userId_key" ON "PlanSubscription"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PlanSubscription_teamId_key" ON "PlanSubscription"("teamId");

-- CreateIndex
CREATE UNIQUE INDEX "PlanSubscription_stripeSubscriptionId_key" ON "PlanSubscription"("stripeSubscriptionId");

-- CreateIndex
CREATE INDEX "PlanSubscription_stripeCustomerId_idx" ON "PlanSubscription"("stripeCustomerId");

-- AddForeignKey
ALTER TABLE "PlanSubscription" ADD CONSTRAINT "PlanSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanSubscription" ADD CONSTRAINT "PlanSubscription_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
