-- Safe additive migration: no existing inventory or customer records are removed.
ALTER TABLE "Show" ADD COLUMN IF NOT EXISTS "published" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Show" ADD COLUMN IF NOT EXISTS "bookingOpenAt" TIMESTAMP(3);
ALTER TABLE "Show" ADD COLUMN IF NOT EXISTS "bookingCloseAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "SeatReservation" (
  "id" TEXT NOT NULL,
  "showId" TEXT NOT NULL,
  "seatLabel" TEXT NOT NULL,
  "lockId" TEXT,
  "expiresAt" TIMESTAMP(3),
  "paid" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SeatReservation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SeatReservation_showId_seatLabel_key" ON "SeatReservation"("showId", "seatLabel");
CREATE INDEX IF NOT EXISTS "SeatReservation_showId_paid_expiresAt_idx" ON "SeatReservation"("showId", "paid", "expiresAt");
CREATE INDEX IF NOT EXISTS "SeatReservation_lockId_idx" ON "SeatReservation"("lockId");
DO $$ BEGIN
  ALTER TABLE "SeatReservation" ADD CONSTRAINT "SeatReservation_showId_fkey"
    FOREIGN KEY ("showId") REFERENCES "Show"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
