import { useEffect, useState } from "react";

function Drones() {
  const [drones, setDrones] = useState([]);

  // Fetch drones
  useEffect(() => {
    fetch("http://localhost:3000/api/drones")
      .then((res) => res.json())
      .then((data) => setDrones(data));
  }, []);

  const updateStatus = async (droneId, newStatus) => {
    const res = await fetch(
      `http://localhost:3000/api/drones/${droneId}/status`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      }
    );

    if (!res.ok) {
      alert("Failed to update drone status");
      return;
    }

    const updatedDrone = await res.json();

    // Update UI immediately
    setDrones((prev) =>
      prev.map((d) => (d.id === droneId ? updatedDrone : d))
    );
  };

  return (
    <div>
      <h3>Drone Fleet</h3>

      {drones.map((drone) => (
        <div
          key={drone.id}
          style={{
            border: "1px solid #ccc",
            borderRadius: "6px",
            padding: "15px",
            marginBottom: "15px",
          }}
        >
          <h4>{drone.name}</h4>

          <p>
            <strong>Model:</strong> {drone.model}
          </p>

          <p>
            <strong>Battery:</strong> {drone.batteryLevel}%
          </p>

          <p>
            <strong>Status:</strong> {drone.status}
          </p>

          <select
            value={drone.status}
            onChange={(e) => updateStatus(drone.id, e.target.value)}
          >
            <option value="AVAILABLE">AVAILABLE</option>
            <option value="IN-MISSION">IN-MISSION</option>
            <option value="CHARGING">CHARGING</option>
          </select>
        </div>
      ))}
    </div>
  );
}

export default Drones;
