-- Drone coordinates were stored twice (latitude/longitude and lat/lng).
-- Keep latitude/longitude, which match Waypoint and the API payloads.

-- Preserve any coordinates that only exist in the newer columns.
UPDATE "Drone"
SET
  "latitude" = COALESCE("latitude", "lat"),
  "longitude" = COALESCE("longitude", "lng");

ALTER TABLE "Drone" DROP COLUMN "lat",
DROP COLUMN "lng";
