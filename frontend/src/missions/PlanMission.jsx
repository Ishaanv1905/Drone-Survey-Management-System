import { useEffect, useState } from "react";

function PlanMission() {
  const [name, setName] = useState("");
  const [drones, setDrones] = useState([]);
  const [droneId, setDroneId] = useState("");
  const [altitude, setAltitude] = useState(50);
  const [overlapPercent, setOverlapPercent] = useState(70);
  const [areaType, setAreaType] = useState("GRID");
  const [waypoints, setWaypoints] = useState([
    { latitude: "", longitude: "", sequence: 1 },
  ]);

  // Fetch drones for dropdown
  useEffect(() => {
    fetch("http://localhost:3000/api/drones")
      .then((res) => res.json())
      .then((data) => setDrones(data));
  }, []);

  const addWaypoint = () => {
    setWaypoints([
      ...waypoints,
      { latitude: "", longitude: "", sequence: waypoints.length + 1 },
    ]);
  };

  const removeWaypoint = (index) => {
    const newWaypoints = waypoints.filter((_, i) => i !== index);
    // Re-sequence waypoints
    const resequenced = newWaypoints.map((wp, i) => ({
      ...wp,
      sequence: i + 1,
    }));
    setWaypoints(resequenced);
  };

  const updateWaypoint = (index, field, value) => {
    const newWaypoints = [...waypoints];
    newWaypoints[index] = { ...newWaypoints[index], [field]: value };
    setWaypoints(newWaypoints);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validate waypoints
    const validWaypoints = waypoints.filter(
      (wp) => wp.latitude && wp.longitude
    );

    if (validWaypoints.length < 2) {
      alert("Please add at least 2 waypoints");
      return;
    }

    // Validate latitude/longitude ranges
    for (const wp of validWaypoints) {
      const lat = parseFloat(wp.latitude);
      const lng = parseFloat(wp.longitude);
      if (isNaN(lat) || lat < -90 || lat > 90) {
        alert(`Invalid latitude: ${wp.latitude}. Must be between -90 and 90`);
        return;
      }
      if (isNaN(lng) || lng < -180 || lng > 180) {
        alert(`Invalid longitude: ${wp.longitude}. Must be between -180 and 180`);
        return;
      }
    }

    const missionData = {
      name,
      droneId: Number(droneId),
      areaType,
      altitude: Number(altitude),
      overlapPercent: Number(overlapPercent),
      waypoints: validWaypoints.map((wp) => ({
        latitude: parseFloat(wp.latitude),
        longitude: parseFloat(wp.longitude),
        sequence: wp.sequence,
      })),
    };

    try {
      const res = await fetch("http://localhost:3000/api/missions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(missionData),
      });

      const data = await res.json();

      if (res.ok) {
        alert("Mission created successfully!");
        setName("");
        setWaypoints([{ latitude: "", longitude: "", sequence: 1 }]);
      } else {
        alert(`Failed to create mission: ${data.error || "Unknown error"}`);
      }
    } catch (error) {
      console.error("Error creating mission:", error);
      alert("Failed to create mission. Please check your connection.");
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

        <div style={{ marginTop: "20px" }}>
          <label>
            <strong>Waypoints (minimum 2 required):</strong>
          </label>
          {waypoints.map((wp, index) => (
            <div
              key={index}
              style={{
                border: "1px solid #ddd",
                padding: "10px",
                marginTop: "10px",
                borderRadius: "4px",
              }}
            >
              <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                <div>
                  <label>Latitude:</label>
                  <input
                    type="number"
                    step="any"
                    value={wp.latitude}
                    onChange={(e) =>
                      updateWaypoint(index, "latitude", e.target.value)
                    }
                    placeholder="e.g., 12.9716"
                    required
                    style={{ width: "150px", marginLeft: "5px" }}
                  />
                </div>
                <div>
                  <label>Longitude:</label>
                  <input
                    type="number"
                    step="any"
                    value={wp.longitude}
                    onChange={(e) =>
                      updateWaypoint(index, "longitude", e.target.value)
                    }
                    placeholder="e.g., 77.5946"
                    required
                    style={{ width: "150px", marginLeft: "5px" }}
                  />
                </div>
                <div>
                  <label>Sequence:</label>
                  <input
                    type="number"
                    value={wp.sequence}
                    readOnly
                    style={{ width: "60px", marginLeft: "5px" }}
                  />
                </div>
                {waypoints.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeWaypoint(index)}
                    style={{
                      background: "#dc3545",
                      color: "white",
                      border: "none",
                      padding: "5px 10px",
                      borderRadius: "4px",
                      cursor: "pointer",
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={addWaypoint}
            style={{
              marginTop: "10px",
              background: "#28a745",
              color: "white",
              border: "none",
              padding: "8px 15px",
              borderRadius: "4px",
              cursor: "pointer",
            }}
          >
            + Add Waypoint
          </button>
        </div>

        <br />
        <button type="submit">Create Mission</button>
      </form>
    </div>
  );
}

export default PlanMission;
