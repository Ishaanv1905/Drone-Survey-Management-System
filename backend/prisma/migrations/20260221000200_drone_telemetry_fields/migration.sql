ALTER TABLE "Drone"
ADD COLUMN "lat" DOUBLE PRECISION,
ADD COLUMN "lng" DOUBLE PRECISION,
ADD COLUMN "altitude" DOUBLE PRECISION,
ADD COLUMN "speed" DOUBLE PRECISION,
ADD COLUMN "signalStrength" INTEGER;

-- Backfill new lat/lng from existing coordinates where present
UPDATE "Drone"
SET
  "lat" = "latitude",
  "lng" = "longitude"
WHERE "latitude" IS NOT NULL OR "longitude" IS NOT NULL;

-- Initialize signal strength for existing drones
UPDATE "Drone"
SET "signalStrength" = 100
WHERE "signalStrength" IS NULL;
