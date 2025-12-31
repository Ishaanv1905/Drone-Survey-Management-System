import { useEffect, useState } from "react";
import socket from "../socket";

function ViewMissions() {
  const [missions, setMissions] = useState([]);

  // 1️⃣ Fetch missions initially
  useEffect(() => {
    fetch("http://localhost:3000/api/missions")
      .then((res) => res.json())
      .then((data) => setMissions(data));
  }, []);

  // 2️⃣ Listen for WebSocket mission updates
  useEffect(() => {
    socket.on("mission_update", (update) => {
      console.log("LIVE UPDATE:", update);

      setMissions((prevMissions) =>
        prevMissions.map((mission) =>
          mission.id === update.missionId
            ? {
                 ...mission,
                status: update.status ?? mission.status,
                progressPercent:
                update.progress !== undefined
              ? update.progress
              : mission.progressPercent,
              }
            : mission
        )
      );
    });

    // Cleanup listener when component unmounts
    return () => {
      socket.off("mission_update");
    };
  }, []);

  // 3️⃣ Handle mission control actions
  const handleAction = async (missionId, action) => {
  // 🔥 1. Optimistically update UI immediately
  setMissions((prevMissions) =>
    prevMissions.map((mission) => {
      if (mission.id !== missionId) return mission;

      if (action === "pause") {
        return { ...mission, status: "PAUSED" };
      }

      if (action === "resume") {
        return { ...mission, status: "RUNNING" };
      }

      if (action === "abort") {
        return { ...mission, status: "ABORTED" };
      }

      if (action === "start") {
        return { ...mission, status: "RUNNING" };
      }

      return mission;
    })
  );

  // 🔁 2. Tell backend to actually do it
  try {
    await fetch(
      `http://localhost:3000/api/missions/${missionId}/${action}`,
      { method: "POST" }
    );
  } catch (err) {
    console.error("Action failed:", err);
    // (Optional rollback could be added here)
  }
};

  return (
    <div>
      <h3>Live Missions</h3>

      {missions.length === 0 && <p>No missions found.</p>}

      {missions.map((mission) => (
        <div
          key={mission.id}
          style={{
            border: "1px solid #ccc",
            borderRadius: "6px",
            padding: "15px",
            marginBottom: "15px",
          }}
        >
          <h4>{mission.name}</h4>

          <p>
            <strong>Drone:</strong> {mission.drone?.name}
          </p>

          <p>
            <strong>Status:</strong> {mission.status}
          </p>

          {/* Progress bar */}
          <div style={{ width: "300px", background: "#ddd" }}>
            <div
              style={{
                width: `${mission.progressPercent || 0}%`,
                background: "green",
                color: "white",
                padding: "2px",
              }}
            >
              {mission.progressPercent || 0}%
            </div>
          </div>

          {/* Control buttons */}
          <div style={{ marginTop: "10px" }}>
            {mission.status === "PLANNED" && (
              <button onClick={() => handleAction(mission.id, "start")}>
                Start
              </button>
            )}

            {mission.status === "RUNNING" && (
              <>
                <button onClick={() => handleAction(mission.id, "pause")}>
                  Pause
                </button>
                <button onClick={() => handleAction(mission.id, "abort")}>
                  Abort
                </button>
              </>
            )}

            {mission.status === "PAUSED" && (
              <>
                <button onClick={() => handleAction(mission.id, "resume")}>
                  Resume
                </button>
                <button onClick={() => handleAction(mission.id, "abort")}>
                  Abort
                </button>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export default ViewMissions;
