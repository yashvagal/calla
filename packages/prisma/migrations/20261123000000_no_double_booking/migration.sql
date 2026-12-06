-- One live booking per host per start time. The app checks availability before booking,
-- but two requests for the same slot can still race past that check; this makes the
-- second one fail instead of double-booking the host.
-- Seated events keep one Booking row per slot (seats are BookingSeat rows), and collective
-- or round-robin bookings have one row per host, so a host never legitimately needs two.
-- If old data already has a clash, skip the index rather than block the deploy.
DO $$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS "Booking_userId_startTime_live_key"
    ON "Booking" ("userId", "startTime")
    WHERE "userId" IS NOT NULL AND "status" IN ('accepted', 'pending', 'awaiting_host');
EXCEPTION
  WHEN unique_violation THEN
    RAISE NOTICE 'Booking_userId_startTime_live_key skipped: existing bookings already overlap';
END
$$;
