-- CreateTable
CREATE TABLE "RoutingForm" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER,
    "teamId" INTEGER,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "questions" JSONB NOT NULL,
    "rules" JSONB NOT NULL,
    "fallbackEventTypeId" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoutingForm_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RoutingForm_owner_check" CHECK (("userId" IS NULL) <> ("teamId" IS NULL))
);

-- CreateIndex
CREATE UNIQUE INDEX "RoutingForm_userId_slug_key" ON "RoutingForm"("userId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "RoutingForm_teamId_slug_key" ON "RoutingForm"("teamId", "slug");

-- AddForeignKey
ALTER TABLE "RoutingForm" ADD CONSTRAINT "RoutingForm_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoutingForm" ADD CONSTRAINT "RoutingForm_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
