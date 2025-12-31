import { useEffect, useState } from "react";

function PlanMission() {
  const [name, setName] = useState("");
  const [drones, setDrones] = useState([]);
  const [droneId, setDroneId] = useState("");
  const [altitude, setAltitude] = useState(50);
  const [overlapPercent, setOverlapPercent] = useState(70);
  const [areaType, setAreaType] = useState("GRID");

  // Fetch drones for dropdown
  useEffect(() => {
    fetch("http://localhost:3000/api/drones")
      .then((res) => res.json())
      .then((data) => setDrones(data));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();

    const missionData = {
      name,
      droneId: Number(droneId),
      areaType,
      altitude: Number(altitude),
      overlapPercent: Number(overlapPercent),
      waypoints: [
        { latitude: 12.9716, longitude: 77.5946, sequence: 1 },
        { latitude: 12.9726, longitude: 77.5956, sequence: 2 },
        { latitude: 12.9736, longitude: 77.5966, sequence: 3 },
      ],
    };

    const res = await fetch("http://localhost:3000/api/missions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(missionData),
    });

    if (res.ok) {
      alert("Mission created successfully!");
      setName("");
    } else {
      alert("Failed to create mission");
    }
  };

  return (
    <div>
      <h3>Plan New Mission</h3>

      <form onSubmit={handleSubmit}>
        <div>
          <label>Mission Name:</label><br />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div>
          <label>Select Drone:</label><br />
          <select
            value={droneId}
            onChange={(e) => setDroneId(e.target.value)}
            required
          >
            <option value="">-- Select Drone --</option>
            {drones.map((drone) => (
              <option key={drone.id} value={drone.id}>
                {drone.name} ({drone.status})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label>Flight Altitude (m):</label><br />
          <input
            type="number"
            value={altitude}
            onChange={(e) => setAltitude(e.target.value)}
          />
        </div>

        <div>
          <label>Overlap Percentage:</label><br />
          <input
            type="number"
            value={overlapPercent}
            onChange={(e) => setOverlapPercent(e.target.value)}
          />
        </div>

        <div>
          <label>Survey Pattern:</label><br />
          <select
            value={areaType}
            onChange={(e) => setAreaType(e.target.value)}
          >
            <option value="GRID">Grid</option>
            <option value="CROSSHATCH">Crosshatch</option>
            <option value="PERIMETER">Perimeter</option>
          </select>
        </div>

        <br />
        <button type="submit">Create Mission</button>
      </form>
    </div>
  );
}

export default PlanMission;
