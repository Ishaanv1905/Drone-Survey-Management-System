import { useEffect, useState } from "react";

function App() {
  const [drones, setDrones] = useState([]);
  const [missions, setMissions] = useState([]);

  // Fetch drones
  useEffect(() => {
    fetch("http://localhost:3000/api/drones")
      .then((res) => res.json())
      .then(setDrones)
      .catch(console.error);
  }, []);

  // Fetch missions
  useEffect(() => {
    fetch("http://localhost:3000/api/missions")
      .then((res) => res.json())
      .then(setMissions)
      .catch(console.error);
  }, []);
  // Call backend to control mission
function controlMission(missionId, action) {
  fetch(`http://localhost:3000/api/missions/${missionId}/${action}`, {
    method: "POST",
  })
    .then((res) => res.json())
    .then(() => {
      // Refresh missions after action
      return fetch("http://localhost:3000/api/missions")
        .then((res) => res.json())
        .then(setMissions);
    })
    .catch(console.error);
}

  return (
    <div style={{ padding: "20px" }}>
      <h1>Drone Survey Management System</h1>

      <h2>Drones</h2>
      <ul>
        {drones.map((drone) => (
          <li key={drone.id}>
            {drone.name} — {drone.status} — Battery {drone.batteryPercent}%
          </li>
        ))}
      </ul>

      <h2>Missions</h2>
          <ul>
      {missions.map((mission) => (
        <li key={mission.id} style={{ marginBottom: "15px" }}>
          <strong>{mission.name}</strong> <br />
          Status: {mission.status} <br />
          Progress: {mission.progressPercent}% <br />
          Drone: {mission.drone?.name} <br />

          {/* CONTROL BUTTONS */}
          {mission.status === "PLANNED" && (
            <button onClick={() => controlMission(mission.id, "start")}>
              Start
            </button>
          )}

          {mission.status === "RUNNING" && (
            <>
              <button onClick={() => controlMission(mission.id, "pause")}>
                Pause
              </button>
              <button onClick={() => controlMission(mission.id, "abort")}>
                Abort
              </button>
            </>
          )}

          {mission.status === "PAUSED" && (
            <>
              <button onClick={() => controlMission(mission.id, "resume")}>
                Resume
              </button>
              <button onClick={() => controlMission(mission.id, "abort")}>
                Abort
              </button>
            </>
          )}
        </li> 
      ))}
    </ul>

    </div>
  );
}

export default App;
