import { useEffect, useState } from "react";
import socket from "../socket";
import { MapContainer, TileLayer, Marker, Popup, Polyline } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ACTIVE_MISSION_STATUSES, MISSION_STATUSES, SOCKET_EVENTS } from "@drone-survey/shared";
import { API_URL } from "../config";

// Fix for default marker icons in React-Leaflet
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
  iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
  shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
});

function ViewMissions() {
  const [missions, setMissions] = useState([]);
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [expandedMission, setExpandedMission] = useState(null);
  const [missionDetails, setMissionDetails] = useState({});
  const [reloadKey, setReloadKey] = useState(0);
  const [actionError, setActionError] = useState("");

  // Fetch missions (re-runs on page/filter change and after a failed action)
  useEffect(() => {
    const params = new URLSearchParams({ page, limit: limit.toString() });
    if (statusFilter) params.append("status", statusFilter);

    fetch(`${API_URL}/api/missions?${params}`)
      .then((res) => res.json())
      .then((data) => {
        setMissions(data.missions || data); // Handle both paginated and non-paginated responses
        if (data.pagination) {
          setTotalPages(data.pagination.totalPages);
        }
      })
      .catch((err) => console.error("Error fetching missions:", err));
  }, [page, limit, statusFilter, reloadKey]);

  // Listen for live mission and drone updates over WebSocket
  useEffect(() => {
    socket.on(SOCKET_EVENTS.MISSION_UPDATE, (update) => {
      setMissions((prevMissions) =>
        prevMissions.map((mission) =>
          mission.id === update.missionId
            ? {
                ...mission,
                status: update.status ?? mission.status,
                progressPercent:
                  update.progress !== undefined ? update.progress : mission.progressPercent,
              }
            : mission,
        ),
      );
    });

    socket.on(SOCKET_EVENTS.DRONE_UPDATE, (updatedDrone) => {
      setMissions((prevMissions) =>
        prevMissions.map((mission) =>
          mission.drone?.id === updatedDrone.id
            ? { ...mission, drone: { ...mission.drone, ...updatedDrone } }
            : mission,
        ),
      );

      setMissionDetails((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((missionId) => {
          const details = next[missionId];
          if (details?.drone?.id === updatedDrone.id) {
            next[missionId] = {
              ...details,
              drone: { ...details.drone, ...updatedDrone },
            };
          }
        });
        return next;
      });
    });

    // Cleanup listener when component unmounts
    return () => {
      socket.off(SOCKET_EVENTS.MISSION_UPDATE);
      socket.off(SOCKET_EVENTS.DRONE_UPDATE);
    };
  }, []);

  // Fetch full mission details when expanded
  const fetchMissionDetails = async (missionId) => {
    if (missionDetails[missionId]) {
      return; // Already fetched
    }

    try {
      const res = await fetch(`${API_URL}/api/missions/${missionId}`);

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({ error: "Unknown error" }));
        console.error(`Failed to fetch mission ${missionId}:`, res.status, errorData);
        setMissionDetails((prev) => ({
          ...prev,
          [missionId]: { error: errorData.error || "Failed to load mission details" },
        }));
        return;
      }

      const details = await res.json();
      setMissionDetails((prev) => ({
        ...prev,
        [missionId]: details,
      }));
    } catch (err) {
      console.error("Error fetching mission details:", err);
      setMissionDetails((prev) => ({
        ...prev,
        [missionId]: { error: "Network error. Please check your connection." },
      }));
    }
  };

  // Toggle mission expansion
  const toggleExpand = (missionId) => {
    if (expandedMission === missionId) {
      setExpandedMission(null);
    } else {
      setExpandedMission(missionId);
      fetchMissionDetails(missionId);
    }
  };

  // Calculate estimated time remaining
  const calculateETA = (mission) => {
    if (mission.status !== "IN_PROGRESS" || !mission.startTime || !mission.progressPercent) {
      return null;
    }

    const elapsed = (new Date() - new Date(mission.startTime)) / 1000; // seconds
    const progress = mission.progressPercent;

    if (progress === 0) return null;

    const totalEstimated = (elapsed / progress) * 100;
    const remaining = totalEstimated - elapsed;

    if (remaining < 0) return "Less than 1 minute";

    const minutes = Math.floor(remaining / 60);
    const seconds = Math.floor(remaining % 60);

    return `${minutes}m ${seconds}s`;
  };

  // Mission control actions: start, or abort (which also cancels a PLANNED mission)
  const handleAction = async (missionId, action) => {
    setActionError("");

    // Optimistic update; live WebSocket events confirm the real state
    setMissions((prevMissions) =>
      prevMissions.map((mission) => {
        if (mission.id !== missionId) return mission;
        if (action === "abort") return { ...mission, status: "ABORTED" };
        if (action === "start") return { ...mission, status: "ARMED" };
        return mission;
      }),
    );

    try {
      const res = await fetch(`${API_URL}/api/missions/${missionId}/${action}`, {
        method: "POST",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Could not ${action} mission`);
      }
    } catch (err) {
      setActionError(err.message || `Could not ${action} mission`);
      setReloadKey((k) => k + 1); // roll back to the server's state
    }
  };

  return (
    <div>
      <h3>Live Missions</h3>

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
            {MISSION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>
      </div>

      {actionError && (
        <div
          style={{
            background: "#fdecea",
            color: "#b71c1c",
            padding: "10px",
            borderRadius: "4px",
            marginBottom: "15px",
          }}
        >
          {actionError}
        </div>
      )}

      {missions.length === 0 && <p>No missions found.</p>}

      {missions.map((mission) => {
        const isExpanded = expandedMission === mission.id;
        const details = missionDetails[mission.id];
        const waypoints = details?.waypoints || [];
        const eta = calculateETA(mission);

        // Calculate map center from waypoints or use default
        const getMapCenter = () => {
          if (waypoints.length > 0) {
            const avgLat = waypoints.reduce((sum, wp) => sum + wp.latitude, 0) / waypoints.length;
            const avgLng = waypoints.reduce((sum, wp) => sum + wp.longitude, 0) / waypoints.length;
            return [avgLat, avgLng];
          }
          return [12.9716, 77.5946]; // Default center
        };

        return (
          <div
            key={mission.id}
            style={{
              border: "1px solid #ccc",
              borderRadius: "6px",
              padding: "15px",
              marginBottom: "15px",
              background: isExpanded ? "#f9f9f9" : "#fff",
              transition: "all 0.3s ease",
            }}
          >
            {/* Mission Header */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                cursor: "pointer",
              }}
              onClick={() => toggleExpand(mission.id)}
            >
              <div style={{ flex: 1 }}>
                <h4 style={{ margin: "0 0 10px 0" }}>{mission.name}</h4>
                <div style={{ display: "flex", gap: "20px", fontSize: "14px" }}>
                  <span>
                    <strong>Drone:</strong> {mission.drone?.name}
                  </span>
                  <span>
                    <strong>Status:</strong>{" "}
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: "4px",
                        background:
                          mission.status === "IN_PROGRESS"
                            ? "#d4edda"
                            : mission.status === "COMPLETED"
                              ? "#d1ecf1"
                              : mission.status === "FAILED"
                                ? "#f5c6cb"
                                : mission.status === "ABORTED"
                                  ? "#f8d7da"
                                  : "#fff3cd",
                        color: "#333",
                      }}
                    >
                      {mission.status}
                    </span>
                  </span>
                  {eta && (
                    <span>
                      <strong>ETA:</strong> {eta}
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleExpand(mission.id);
                }}
                style={{
                  padding: "5px 15px",
                  background: isExpanded ? "#dc3545" : "#2563eb",
                  color: "white",
                  border: "none",
                  borderRadius: "4px",
                  cursor: "pointer",
                }}
              >
                {isExpanded ? "Collapse" : "View Details"}
              </button>
            </div>

            {/* Progress bar */}
            <div style={{ marginTop: "10px", width: "100%", maxWidth: "400px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: "12px",
                  marginBottom: "5px",
                }}
              >
                <span>Progress</span>
                <span>{mission.progressPercent || 0}%</span>
              </div>
              <div
                style={{
                  width: "100%",
                  background: "#ddd",
                  borderRadius: "4px",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${mission.progressPercent || 0}%`,
                    background: mission.status === "COMPLETED" ? "#28a745" : "#2563eb",
                    color: "white",
                    padding: "4px",
                    textAlign: "center",
                    fontSize: "12px",
                    transition: "width 0.3s ease",
                  }}
                >
                  {mission.progressPercent || 0}%
                </div>
              </div>
            </div>

            {/* Control buttons */}
            <div style={{ marginTop: "10px", display: "flex", gap: "10px" }}>
              {mission.status === "PLANNED" && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAction(mission.id, "start");
                  }}
                  style={{
                    padding: "6px 12px",
                    background: "#28a745",
                    color: "white",
                    border: "none",
                    borderRadius: "4px",
                    cursor: "pointer",
                  }}
                >
                  Start
                </button>
              )}

              {mission.status === "PLANNED" && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (window.confirm(`Cancel "${mission.name}"? The drone will be released.`)) {
                      handleAction(mission.id, "abort");
                    }
                  }}
                  style={{
                    padding: "6px 12px",
                    background: "#6b7280",
                    color: "white",
                    border: "none",
                    borderRadius: "4px",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
              )}

              {ACTIVE_MISSION_STATUSES.includes(mission.status) && (
                <>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (window.confirm(`Abort "${mission.name}" mid-flight?`)) {
                        handleAction(mission.id, "abort");
                      }
                    }}
                    style={{
                      padding: "6px 12px",
                      background: "#dc3545",
                      color: "white",
                      border: "none",
                      borderRadius: "4px",
                      cursor: "pointer",
                    }}
                  >
                    Abort
                  </button>
                </>
              )}
            </div>

            {/* Expanded Details */}
            {isExpanded && (
              <div
                style={{
                  marginTop: "20px",
                  paddingTop: "20px",
                  borderTop: "2px solid #ddd",
                  animation: "slideDown 0.3s ease",
                }}
              >
                {details ? (
                  details.error ? (
                    <div style={{ padding: "20px", textAlign: "center", color: "#dc3545" }}>
                      <strong>Error:</strong> {details.error}
                    </div>
                  ) : (
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
                      {/* Mission Details */}
                      <div>
                        <h5 style={{ marginTop: 0 }}>Mission Details</h5>
                        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                          <div>
                            <strong>Altitude:</strong> {details.altitude} m
                          </div>
                          <div>
                            <strong>Overlap:</strong> {details.overlapPercent}%
                          </div>
                          <div>
                            <strong>Pattern:</strong> {details.areaType}
                          </div>
                          <div>
                            <strong>Waypoints:</strong> {waypoints.length}
                          </div>
                          {details.startTime && (
                            <div>
                              <strong>Start Time:</strong>{" "}
                              {new Date(details.startTime).toLocaleString()}
                            </div>
                          )}
                          {details.endTime && (
                            <div>
                              <strong>End Time:</strong>{" "}
                              {new Date(details.endTime).toLocaleString()}
                            </div>
                          )}
                          {details.startTime && details.endTime && (
                            <div>
                              <strong>Duration:</strong>{" "}
                              {Math.round(
                                (new Date(details.endTime) - new Date(details.startTime)) / 1000,
                              )}{" "}
                              seconds
                            </div>
                          )}
                          {details.report && (
                            <>
                              <div>
                                <strong>Distance:</strong> {details.report.distanceMeters} m
                              </div>
                              <div>
                                <strong>Area Covered:</strong> {details.report.areaCovered} sq m
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Map View */}
                      <div>
                        <h5 style={{ marginTop: 0 }}>Flight Path</h5>
                        {waypoints.length > 0 ? (
                          <div
                            style={{
                              border: "2px solid #ddd",
                              borderRadius: "8px",
                              overflow: "hidden",
                              height: "300px",
                            }}
                          >
                            <MapContainer
                              center={getMapCenter()}
                              zoom={13}
                              style={{ height: "100%", width: "100%" }}
                              scrollWheelZoom={true}
                            >
                              <TileLayer
                                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                              />

                              {/* Waypoint markers */}
                              {waypoints.map((wp, idx) => {
                                const isCompleted =
                                  mission.status === "IN_PROGRESS" &&
                                  mission.progressPercent &&
                                  idx <
                                    Math.floor((waypoints.length * mission.progressPercent) / 100);

                                return (
                                  <Marker key={wp.id} position={[wp.latitude, wp.longitude]}>
                                    <Popup>
                                      Waypoint {wp.sequence}
                                      <br />
                                      {isCompleted ? "✓ Completed" : "Pending"}
                                    </Popup>
                                  </Marker>
                                );
                              })}

                              {/* Flight path polyline */}
                              {waypoints.length >= 2 && (
                                <>
                                  {/* Completed path (green) */}
                                  {mission.status === "IN_PROGRESS" &&
                                    mission.progressPercent > 0 && (
                                      <Polyline
                                        positions={waypoints
                                          .slice(
                                            0,
                                            Math.max(
                                              1,
                                              Math.floor(
                                                (waypoints.length * mission.progressPercent) / 100,
                                              ),
                                            ),
                                          )
                                          .map((wp) => [wp.latitude, wp.longitude])}
                                        color="#28a745"
                                        weight={3}
                                        opacity={0.8}
                                      />
                                    )}
                                  {/* Remaining path (blue) */}
                                  <Polyline
                                    positions={waypoints.map((wp) => [wp.latitude, wp.longitude])}
                                    color="#2563eb"
                                    weight={2}
                                    opacity={0.5}
                                    dashArray="5, 5"
                                  />
                                </>
                              )}

                              {/* Live drone marker */}
                              {details?.drone?.latitude != null &&
                                details?.drone?.longitude != null && (
                                  <Marker
                                    position={[details.drone.latitude, details.drone.longitude]}
                                  >
                                    <Popup>
                                      {details.drone.name}
                                      <br />
                                      Telemetry: {details.drone.speed ?? 0} m/s,{" "}
                                      {details.drone.altitude ?? 0} m
                                    </Popup>
                                  </Marker>
                                )}
                            </MapContainer>
                          </div>
                        ) : (
                          <div
                            style={{
                              padding: "20px",
                              textAlign: "center",
                              color: "#666",
                              border: "2px dashed #ddd",
                              borderRadius: "8px",
                            }}
                          >
                            No waypoints available
                          </div>
                        )}
                      </div>
                    </div>
                  )
                ) : (
                  <div style={{ textAlign: "center", padding: "20px", color: "#666" }}>
                    Loading mission details...
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Pagination */}
      {totalPages > 1 && (
        <div style={{ marginTop: "20px", display: "flex", gap: "10px", alignItems: "center" }}>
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

export default ViewMissions;
