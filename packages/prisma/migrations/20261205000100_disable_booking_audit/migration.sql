-- No booking flow in this Cal.diy snapshot calls the audit producer, so the flag recorded nothing while
-- looking switched on. Off until the producer is wired into create, reschedule, cancel and accept (Yash, Dec 5).
UPDATE "Feature" SET enabled = false WHERE slug = 'booking-audit';
