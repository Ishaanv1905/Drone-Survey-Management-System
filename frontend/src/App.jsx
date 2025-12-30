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
          <li key={mission.id}>
            <strong>{mission.name}</strong> <br />
            Status: {mission.status} <br />
            Progress: {mission.progressPercent}% <br />
            Drone: {mission.drone?.name}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default App;
