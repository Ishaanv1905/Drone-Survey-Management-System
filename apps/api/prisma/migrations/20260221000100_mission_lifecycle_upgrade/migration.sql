-- Create a new enum with upgraded mission lifecycle states
CREATE TYPE "MissionStatus_new" AS ENUM (
    'PLANNED',
    'ARMED',
    'TAKEOFF',
    'IN_PROGRESS',
    'RETURNING',
    'COMPLETED',
    'FAILED',
    'ABORTED'
);

-- Convert existing Mission.status to the new enum
ALTER TABLE "Mission"
ALTER COLUMN "status" TYPE "MissionStatus_new"
USING (
  CASE
    WHEN "status"::text = 'RUNNING' THEN 'IN_PROGRESS'
    WHEN "status"::text = 'PAUSED' THEN 'IN_PROGRESS'
    ELSE "status"::text
  END
)::"MissionStatus_new";

-- Replace old enum
ALTER TYPE "MissionStatus" RENAME TO "MissionStatus_old";
ALTER TYPE "MissionStatus_new" RENAME TO "MissionStatus";
DROP TYPE "MissionStatus_old";

-- Create MissionLog table
CREATE TABLE "MissionLog" (
    "id" SERIAL NOT NULL,
    "missionId" INTEGER NOT NULL,
    "fromStatus" "MissionStatus",
    "toStatus" "MissionStatus" NOT NULL,
    "message" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MissionLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MissionLog_missionId_idx" ON "MissionLog"("missionId");

ALTER TABLE "MissionLog"
ADD CONSTRAINT "MissionLog_missionId_fkey"
FOREIGN KEY ("missionId") REFERENCES "Mission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
