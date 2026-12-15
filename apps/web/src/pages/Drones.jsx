import socket from "../socket";
import { useEffect, useState } from "react";
import { createDroneSchema, DRONE_STATUSES, SOCKET_EVENTS } from "@drone-survey/shared";
import BatteryIndicator from "../components/BatteryIndicator";
import SignalStrengthIndicator from "../components/SignalStrengthIndicator";
import { API_URL } from "../config";

const EMPTY_DRONE_FORM = {
  name: "",
  batteryPercent: "",
  latitude: "",
  longitude: "",
  altitude: "",
  speed: "",
  signalStrength: "",
};

function Drones() {
  const [drones, setDrones] = useState([]);

  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [newDrone, setNewDrone] = useState(EMPTY_DRONE_FORM);
  const [createError, setCreateError] = useState("");
  const [createSuccess, setCreateSuccess] = useState("");

  const reload = () => setReloadKey((k) => k + 1);

  // Fetch drones whenever the page, filter or reload key changes
  useEffect(() => {
    let ignore = false;
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (statusFilter) params.append("status", statusFilter);

    fetch(`${API_URL}/api/drones?${params}`)
      .then((res) => res.json())
      .then((data) => {
        if (ignore) return;
        setDrones(data.drones || []);
        if (data.pagination) setTotalPages(data.pagination.totalPages);
      })
      .catch((err) => console.error("Error fetching drones:", err));

    return () => {
      ignore = true;
    };
  }, [page, limit, statusFilter, reloadKey]);

  // Live updates: merge telemetry/status changes, refetch when a drone is added
  useEffect(() => {
    socket.on(SOCKET_EVENTS.DRONE_UPDATE, (updatedDrone) => {
      setDrones((prev) =>
        prev.map((d) => (d.id === updatedDrone.id ? { ...d, ...updatedDrone } : d))
      );
    });
    socket.on(SOCKET_EVENTS.DRONE_CREATED, reload);

    return () => {
      socket.off(SOCKET_EVENTS.DRONE_UPDATE);
      socket.off(SOCKET_EVENTS.DRONE_CREATED);
    };
  }, []);

  const handleCreateDrone = async (e) => {
    e.preventDefault();
    setCreateError("");
    setCreateSuccess("");

    const optionalNumber = (value) => (value === "" ? null : Number(value));
    const result = createDroneSchema.safeParse({
      name: newDrone.name,
      batteryPercent: optionalNumber(newDrone.batteryPercent),
      latitude: optionalNumber(newDrone.latitude),
      longitude: optionalNumber(newDrone.longitude),
      altitude: optionalNumber(newDrone.altitude),
      speed: optionalNumber(newDrone.speed),
      signalStrength: optionalNumber(newDrone.signalStrength),
    });
    if (!result.success) {
      setCreateError(result.error.issues[0].message);
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/drones`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result.data),
      });
      const data = await res.json();

      if (!res.ok) {
        setCreateError(data.error || "Failed to add drone");
        return;
      }

      setCreateSuccess("Drone added to fleet successfully");
      setNewDrone(EMPTY_DRONE_FORM);
      // Show the newly created drone, which sorts first
      setPage(1);
      reload();
    } catch {
      setCreateError("Network error. Please try again.");
    }
  };

  const updateStatus = async (droneId, newStatus) => {
    const res = await fetch(`${API_URL}/api/drones/${droneId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      alert(data.error || "Failed to update drone status");
      return;
    }

    setDrones((prev) => prev.map((d) => (d.id === droneId ? data : d)));
  };

  return (
    <div>
      <h2 style={{ marginBottom: "20px" }}>Drone Fleet</h2>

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
            value={newDrone.batteryPercent}
            onChange={(e) =>
              setNewDrone((prev) => ({ ...prev, batteryPercent: e.target.value }))
            }
          />
          <input
            type="number"
            step="any"
            placeholder="Latitude (optional)"
            value={newDrone.latitude}
            onChange={(e) =>
              setNewDrone((prev) => ({ ...prev, latitude: e.target.value }))
            }
          />
          <input
            type="number"
            step="any"
            placeholder="Longitude (optional)"
            value={newDrone.longitude}
            onChange={(e) =>
              setNewDrone((prev) => ({ ...prev, longitude: e.target.value }))
            }
          />
          <input
            type="number"
            step="any"
            placeholder="Altitude m (optional)"
            value={newDrone.altitude}
            onChange={(e) =>
              setNewDrone((prev) => ({ ...prev, altitude: e.target.value }))
            }
          />
          <input
            type="number"
            step="any"
            placeholder="Speed m/s (optional)"
            value={newDrone.speed}
            onChange={(e) =>
              setNewDrone((prev) => ({ ...prev, speed: e.target.value }))
            }
          />
          <input
            type="number"
            placeholder="Signal % (optional)"
            value={newDrone.signalStrength}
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
            {DRONE_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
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
            {drone.latitude != null && drone.longitude != null
              ? `${drone.latitude.toFixed(5)}, ${drone.longitude.toFixed(5)}`
              : "N/A"}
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
              <option value="IN_MISSION" disabled>
                IN_MISSION (set by missions)
              </option>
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
