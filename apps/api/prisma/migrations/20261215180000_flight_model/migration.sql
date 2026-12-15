-- Missions that are still open were planned without a home position, so the new
-- simulator cannot fly them. End them and free their drones.
INSERT INTO "MissionLog" ("missionId", "fromStatus", "toStatus", "message")
SELECT "id", "status", 'ABORTED', 'Ended by the upgrade to the new flight simulator'
FROM "Mission"
WHERE "status" IN ('PLANNED', 'ARMED', 'TAKEOFF', 'IN_PROGRESS', 'RETURNING');

UPDATE "Mission"
SET "status" = 'ABORTED', "endTime" = CURRENT_TIMESTAMP
WHERE "status" IN ('PLANNED', 'ARMED', 'TAKEOFF', 'IN_PROGRESS', 'RETURNING');

UPDATE "Drone"
SET "status" = 'AVAILABLE', "speed" = 0, "altitude" = 0
WHERE "status" = 'IN_MISSION';

-- AlterTable
ALTER TABLE "Mission" ADD COLUMN     "flightSeconds" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "homeLatitude" DOUBLE PRECISION,
ADD COLUMN     "homeLongitude" DOUBLE PRECISION,
ADD COLUMN     "plannedSeconds" INTEGER,
ADD COLUMN     "startBattery" INTEGER;

-- AlterTable
ALTER TABLE "SurveyReport" ADD COLUMN     "batteryUsedPercent" INTEGER,
ADD COLUMN     "groundSampleCm" DOUBLE PRECISION,
ADD COLUMN     "photoCount" INTEGER;

-- CreateIndex
CREATE INDEX "Mission_status_idx" ON "Mission"("status");

-- CreateIndex
CREATE INDEX "Mission_droneId_idx" ON "Mission"("droneId");

-- CreateIndex
CREATE INDEX "Waypoint_missionId_idx" ON "Waypoint"("missionId");

