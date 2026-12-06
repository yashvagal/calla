-- Keep an audit trail of every booking change (created, rescheduled, cancelled, who did it).
UPDATE "Feature" SET enabled = true WHERE slug = 'booking-audit';
