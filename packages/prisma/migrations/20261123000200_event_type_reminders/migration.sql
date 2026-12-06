-- CreateEnum
CREATE TYPE "EventReminderTiming" AS ENUM ('BEFORE_START', 'AFTER_END');

-- CreateEnum
CREATE TYPE "EventReminderRecipient" AS ENUM ('ATTENDEES', 'HOST', 'EVERYONE');

-- CreateTable
CREATE TABLE "EventTypeReminder" (
    "id" SERIAL NOT NULL,
    "eventTypeId" INTEGER NOT NULL,
    "timing" "EventReminderTiming" NOT NULL,
    "offsetMinutes" INTEGER NOT NULL,
    "recipient" "EventReminderRecipient" NOT NULL DEFAULT 'ATTENDEES',
    "subject" TEXT,
    "message" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventTypeReminder_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EventTypeReminder_offset_check" CHECK ("offsetMinutes" BETWEEN 5 AND 43200)
);

-- CreateTable
CREATE TABLE "EventReminderSent" (
    "id" SERIAL NOT NULL,
    "reminderId" INTEGER NOT NULL,
    "bookingId" INTEGER NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventReminderSent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EventTypeReminder_eventTypeId_idx" ON "EventTypeReminder"("eventTypeId");

-- CreateIndex
CREATE INDEX "EventTypeReminder_enabled_idx" ON "EventTypeReminder"("enabled");

-- CreateIndex
CREATE UNIQUE INDEX "EventReminderSent_reminderId_bookingId_key" ON "EventReminderSent"("reminderId", "bookingId");

-- CreateIndex
CREATE INDEX "EventReminderSent_bookingId_idx" ON "EventReminderSent"("bookingId");

-- AddForeignKey
ALTER TABLE "EventTypeReminder" ADD CONSTRAINT "EventTypeReminder_eventTypeId_fkey" FOREIGN KEY ("eventTypeId") REFERENCES "EventType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventReminderSent" ADD CONSTRAINT "EventReminderSent_reminderId_fkey" FOREIGN KEY ("reminderId") REFERENCES "EventTypeReminder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventReminderSent" ADD CONSTRAINT "EventReminderSent_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;
