import socket from "../socket";
import { useEffect, useState } from "react";

function Drones() {
  const [drones, setDrones] = useState([]);

  // Fetch drones
  useEffect(() => {
    fetch("http://localhost:3000/api/drones")
      .then((res) => res.json())
      .then((data) => setDrones(data));
  }, 
  []);
    useEffect(() => {
    socket.on("drone_update", (updatedDrone) => {
      console.log("LIVE DRONE UPDATE:", updatedDrone);

      setDrones((prev) =>
        prev.map((d) =>
          d.id === updatedDrone.id ? updatedDrone : d
        )
      );
    });

    return () => {
      socket.off("drone_update");
    };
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
    <h2 style={{ marginBottom: "20px" }}>🚁 Drone Fleet</h2>

    {drones.map((drone) => (
      <div
        key={drone.id}
        style={{
          border: "1px solid #e0e0e0",
          borderRadius: "10px",
          padding: "16px",
          marginBottom: "16px",
          background: "#fafafa",
        }}
      >
        {/* 🔹 Header row */}
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <div>
            <h3 style={{ margin: 0 }}>{drone.name}</h3>
            <small style={{ color: "#666" }}>
              Drone ID: #{drone.id}
            </small>
          </div>

          {/* Status badge */}
          <span
            style={{
              padding: "6px 10px",
              borderRadius: "6px",
              fontSize: "12px",
              fontWeight: "bold",
              background:
                drone.status === "AVAILABLE"
                  ? "#d4f8d4"
                  : drone.status === "CHARGING"
                  ? "#fff3cd"
                  : "#f8d7da",
              color: "#333",
            }}
          >
            {drone.status}
          </span>
        </div>

        <hr style={{ margin: "12px 0" }} />

        {/* 🔹 Details */}
        <p>
          <strong>Battery:</strong> {drone.batteryPercent}%
        </p>

        <p>
          <strong>Location:</strong>{" "}
          {drone.latitude}, {drone.longitude}
        </p>

        {/* 🔹 Control */}
        <div style={{ marginTop: "10px" }}>
          <label>
            <strong>Change Status:</strong>
          </label>
          <br />
          <select
            value={drone.status}
            onChange={(e) =>
              updateStatus(drone.id, e.target.value)
            }
            style={{ marginTop: "6px" }}
          >
            <option value="AVAILABLE">AVAILABLE</option>
            <option value="CHARGING">CHARGING</option>
            <option value="IN-MISSION">IN-MISSION</option>
          </select>
        </div>
      </div>
    ))}
  </div>
);

}

export default Drones;
