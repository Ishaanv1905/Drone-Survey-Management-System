import socket from "../socket";
import { useEffect, useState } from "react";
import BatteryIndicator from "../components/BatteryIndicator";
import SignalStrengthIndicator from "../components/SignalStrengthIndicator";
import { API_URL } from "../config";

function Drones() {
  const [drones, setDrones] = useState([]);

  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [newDrone, setNewDrone] = useState({
    name: "",
    batteryPercent: "",
    lat: "",
    lng: "",
    altitude: "",
    speed: "",
    signalStrength: "",
  });
  const [createError, setCreateError] = useState("");
  const [createSuccess, setCreateSuccess] = useState("");

  const fetchDrones = async (currentPage = page, currentStatus = statusFilter) => {
    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        limit: limit.toString(),
      });
      if (currentStatus) params.append("status", currentStatus);

      const res = await fetch(`${API_URL}/api/drones?${params}`);
      const data = await res.json();
      setDrones(data.drones || data);
      if (data.pagination) {
        setTotalPages(data.pagination.totalPages);
      }
    } catch (err) {
      console.error("Error fetching drones:", err);
    }
  };

  // Fetch drones
  useEffect(() => {
    fetchDrones(page, statusFilter);
  }, [page, limit, statusFilter]);

  useEffect(() => {
    socket.on("drone_update", (updatedDrone) => {
      console.log("LIVE DRONE UPDATE:", updatedDrone);

      setDrones((prev) =>
        prev.map((d) => (d.id === updatedDrone.id ? updatedDrone : d))
      );
    });

    socket.on("drone_created", (createdDrone) => {
      console.log("LIVE DRONE CREATED:", createdDrone);
      // Refresh current page to keep pagination/state consistent.
      fetchDrones(page, statusFilter);
    });

    return () => {
      socket.off("drone_update");
      socket.off("drone_created");
    };
  }, [page, statusFilter]);

  const handleCreateDrone = async (e) => {
    e.preventDefault();
    setCreateError("");
    setCreateSuccess("");

    const payload = {
      name: newDrone.name,
      batteryPercent:
        newDrone.batteryPercent === "" ? "" : Number(newDrone.batteryPercent),
      lat: newDrone.lat === "" ? null : Number(newDrone.lat),
      lng: newDrone.lng === "" ? null : Number(newDrone.lng),
      altitude: newDrone.altitude === "" ? null : Number(newDrone.altitude),
      speed: newDrone.speed === "" ? null : Number(newDrone.speed),
      signalStrength:
        newDrone.signalStrength === "" ? null : Number(newDrone.signalStrength),
    };

    const res = await fetch(`${API_URL}/api/drones`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    if (!res.ok) {
      setCreateError(data.error || "Failed to add drone");
      return;
    }

    setCreateSuccess("Drone added to fleet successfully");
    setNewDrone({
      name: "",
      batteryPercent: "",
      lat: "",
      lng: "",
      altitude: "",
      speed: "",
      signalStrength: "",
    });
    // Keep UX predictable: show newly created drone on first page.
    setPage(1);
    await fetchDrones(1, statusFilter);
  };

  const updateStatus = async (droneId, newStatus) => {
    const res = await fetch(
      `${API_URL}/api/drones/${droneId}/status`,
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

      {/* Add Drone Form */}
      <div
        style={{
          border: "1px solid #ddd",
          borderRadius: "10px",
          padding: "16px",
          marginBottom: "20px",
          background: "#f8f9fa",
        }}
      >
        <h3 style={{ marginTop: 0 }}>Add Drone to Fleet</h3>

        {createSuccess && (
          <p style={{ color: "#1e7e34", marginBottom: "10px" }}>{createSuccess}</p>
        )}
        {createError && (
          <p style={{ color: "#b02a37", marginBottom: "10px" }}>{createError}</p>
        )}

        <form
          onSubmit={handleCreateDrone}
          style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px" }}
        >
          <input
            type="text"
            placeholder="Drone name"
            value={newDrone.name}
            onChange={(e) =>
              setNewDrone((prev) => ({ ...prev, name: e.target.value }))
            }
          />
          <input
            type="number"
            placeholder="Battery %"
            value={newDrone.batteryPercent || ""}
            onChange={(e) =>
              setNewDrone((prev) => ({ ...prev, batteryPercent: e.target.value }))
            }
          />
          <input
            type="number"
            step="any"
            placeholder="Lat (optional)"
            value={newDrone.lat || ""}
            onChange={(e) =>
              setNewDrone((prev) => ({ ...prev, lat: e.target.value }))
            }
          />
          <input
            type="number"
            step="any"
            placeholder="Lng (optional)"
            value={newDrone.lng || ""}
            onChange={(e) =>
              setNewDrone((prev) => ({ ...prev, lng: e.target.value }))
            }
          />
          <input
            type="number"
            step="any"
            placeholder="Altitude m (optional)"
            value={newDrone.altitude || ""}
            onChange={(e) =>
              setNewDrone((prev) => ({ ...prev, altitude: e.target.value }))
            }
          />
          <input
            type="number"
            step="any"
            placeholder="Speed m/s (optional)"
            value={newDrone.speed || ""}
            onChange={(e) =>
              setNewDrone((prev) => ({ ...prev, speed: e.target.value }))
            }
          />
          <input
            type="number"
            placeholder="Signal % (optional)"
            value={newDrone.signalStrength || ""}
            onChange={(e) =>
              setNewDrone((prev) => ({ ...prev, signalStrength: e.target.value }))
            }
          />
          <div>
            <button type="submit" style={{ padding: "8px 14px" }}>
              Add Drone
            </button>
          </div>
        </form>
      </div>

      {/* Filter by status */}
      <div style={{ marginBottom: "15px" }}>
        <label>
          <strong>Filter by Status:</strong>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            style={{ marginLeft: "10px", padding: "5px" }}
          >
            <option value="">All</option>
            <option value="AVAILABLE">AVAILABLE</option>
            <option value="IN_MISSION">IN_MISSION</option>
            <option value="CHARGING">CHARGING</option>
          </select>
        </label>
      </div>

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
              <small style={{ color: "#666" }}>Drone ID: #{drone.id}</small>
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
          <div>
            <strong>Battery:</strong>{" "}
            <BatteryIndicator level={drone.batteryPercent} />
          </div>

          <div>
            <strong>Signal:</strong>{" "}
            <SignalStrengthIndicator level={drone.signalStrength} />
          </div>

          <p>
            <strong>Location:</strong>{" "}
            {(drone.lat ?? drone.latitude) ?? "N/A"}, {(drone.lng ?? drone.longitude) ?? "N/A"}
          </p>

          <p>
            <strong>Altitude:</strong> {drone.altitude ?? "N/A"} m
          </p>

          <p>
            <strong>Speed:</strong> {drone.speed ?? "N/A"} m/s
          </p>

          <p>
            <strong>Last Heartbeat:</strong>{" "}
            {drone.lastHeartbeat ? new Date(drone.lastHeartbeat).toLocaleTimeString() : "N/A"}
          </p>

          {/* 🔹 Control */}
          <div style={{ marginTop: "10px" }}>
            <label>
              <strong>Change Status:</strong>
            </label>
            <br />
            <select
              value={drone.status}
              onChange={(e) => updateStatus(drone.id, e.target.value)}
              style={{ marginTop: "6px" }}
            >
              <option value="AVAILABLE">AVAILABLE</option>
              <option value="CHARGING">CHARGING</option>
              <option value="IN_MISSION">IN_MISSION</option>
            </select>
          </div>
        </div>
      ))}

      {/* Pagination */}
      {totalPages > 1 && (
        <div
          style={{
            marginTop: "20px",
            display: "flex",
            gap: "10px",
            alignItems: "center",
          }}
        >
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            style={{ padding: "8px 15px" }}
          >
            Previous
          </button>
          <span>
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            style={{ padding: "8px 15px" }}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );

}

export default Drones;
