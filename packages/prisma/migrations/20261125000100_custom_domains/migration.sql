-- CreateEnum
CREATE TYPE "CustomDomainStatus" AS ENUM ('PENDING', 'ACTIVE', 'FAILED');

-- CreateTable
CREATE TABLE "CustomDomain" (
    "id" SERIAL NOT NULL,
    "hostname" TEXT NOT NULL,
    "userId" INTEGER,
    "teamId" INTEGER,
    "status" "CustomDomainStatus" NOT NULL DEFAULT 'PENDING',
    "cloudflareId" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomDomain_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CustomDomain_owner_check" CHECK (("userId" IS NULL) <> ("teamId" IS NULL))
);

-- CreateIndex
CREATE UNIQUE INDEX "CustomDomain_hostname_key" ON "CustomDomain"("hostname");

-- CreateIndex
CREATE UNIQUE INDEX "CustomDomain_userId_key" ON "CustomDomain"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomDomain_teamId_key" ON "CustomDomain"("teamId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomDomain_cloudflareId_key" ON "CustomDomain"("cloudflareId");

-- AddForeignKey
ALTER TABLE "CustomDomain" ADD CONSTRAINT "CustomDomain_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomDomain" ADD CONSTRAINT "CustomDomain_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
