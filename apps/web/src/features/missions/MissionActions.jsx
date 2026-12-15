import { ACTIVE_MISSION_STATUSES } from "@drone-survey/shared";
import { OctagonX, Play, X } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/Dialog";
import { useAbortMission, useStartMission } from "../../lib/queries";

// The buttons that make sense for a mission in its current status.
export function MissionActions({ mission }) {
  const [request, setRequest] = useState(null);
  const start = useStartMission();
  const abort = useAbortMission();

  const isPlanned = mission.status === "PLANNED";
  const isActive = ACTIVE_MISSION_STATUSES.includes(mission.status);
  if (!isPlanned && !isActive) return null;

  const askToAbort = () =>
    setRequest({
      title: isPlanned ? "Cancel this mission?" : "Abort this mission?",
      body: isPlanned
        ? `“${mission.name}” will not fly, and ${mission.drone.name} will be free for other missions.`
        : `${mission.drone.name} will stop “${mission.name}” and land. The mission cannot be resumed.`,
      action: isPlanned ? "Cancel mission" : "Abort mission",
      onConfirm: () => abort.mutate(mission.id),
    });

  return (
    <div className="flex justify-end gap-2">
      {isPlanned && (
        <Button
          variant="primary"
          icon={Play}
          busy={start.isPending}
          onClick={() => start.mutate(mission.id)}
        >
          Start
        </Button>
      )}
      <Button
        variant={isPlanned ? "secondary" : "danger"}
        icon={isPlanned ? X : OctagonX}
        busy={abort.isPending}
        onClick={askToAbort}
      >
        {isPlanned ? "Cancel" : "Abort"}
      </Button>
      <ConfirmDialog request={request} onClose={() => setRequest(null)} />
    </div>
  );
}
