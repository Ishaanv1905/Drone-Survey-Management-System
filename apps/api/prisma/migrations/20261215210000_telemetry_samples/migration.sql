-- CreateTable
CREATE TABLE "TelemetrySample" (
    "second" INTEGER NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "altitude" DOUBLE PRECISION NOT NULL,
    "speed" DOUBLE PRECISION NOT NULL,
    "batteryPercent" INTEGER NOT NULL,
    "signalStrength" INTEGER NOT NULL,
    "missionId" INTEGER NOT NULL,

    CONSTRAINT "TelemetrySample_pkey" PRIMARY KEY ("missionId","second")
);

-- AddForeignKey
ALTER TABLE "TelemetrySample" ADD CONSTRAINT "TelemetrySample_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "Mission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
