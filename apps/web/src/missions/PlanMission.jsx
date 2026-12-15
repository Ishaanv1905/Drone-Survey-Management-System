import { useEffect, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { API_URL } from "../config";

// Fix for default marker icons in React-Leaflet
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
  iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
  shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
});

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

  const [errors, setErrors] = useState({});
  const [successMessage, setSuccessMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [mapCenter, setMapCenter] = useState([12.9716, 77.5946]); // Default: Bangalore
  const mapZoom = 13;

  // Only drones that are free can be assigned to a new mission
  useEffect(() => {
    fetch(`${API_URL}/api/drones?status=AVAILABLE&limit=100`)
      .then((res) => res.json())
      .then((data) => setDrones(data.drones || data || []))
      .catch(() => setDrones([]));
  }, []);

  const addWaypoint = () => {
    setSuccessMessage("");
    setWaypoints((prev) => [
      ...prev,
      { latitude: "", longitude: "", sequence: prev.length + 1 },
    ]);
  };

  const removeWaypoint = (index) => {
    setSuccessMessage("");
    if (waypoints.length <= 1) return;

    const updated = waypoints
      .filter((_, i) => i !== index)
      .map((wp, i) => ({ ...wp, sequence: i + 1 }));

    setWaypoints(updated);
  };

  const updateWaypoint = (index, field, value) => {
    setSuccessMessage("");
    setWaypoints((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      
      // If updating lat/lng and both are valid, center map on first valid waypoint
      if ((field === "latitude" || field === "longitude") && copy[index].latitude && copy[index].longitude) {
        const lat = parseFloat(copy[index].latitude);
        const lng = parseFloat(copy[index].longitude);
        if (!isNaN(lat) && !isNaN(lng)) {
          setMapCenter([lat, lng]);
        }
      }
      
      return copy;
    });
  };

  // Add waypoint from map click
  const addWaypointFromMap = (lat, lng) => {
    setSuccessMessage("");
    const newSequence = waypoints.length + 1;
    setWaypoints((prev) => [
      ...prev,
      { latitude: lat.toString(), longitude: lng.toString(), sequence: newSequence },
    ]);
    setMapCenter([lat, lng]);
  };

  // Update waypoint position from dragged marker
  const updateWaypointPosition = (index, lat, lng) => {
    setSuccessMessage("");
    setWaypoints((prev) => {
      const copy = [...prev];
      copy[index] = {
        ...copy[index],
        latitude: lat.toString(),
        longitude: lng.toString(),
      };
      return copy;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSuccessMessage("");

    const newErrors = {};

    if (!name.trim()) {
      newErrors.name = "Mission name is required";
    }

    if (!droneId) {
      newErrors.droneId = "Please select a drone";
    }

    if (altitude <= 0 || altitude > 500) {
      newErrors.altitude = "Altitude must be between 1 and 500 meters";
    }

    if (overlapPercent < 0 || overlapPercent > 100) {
      newErrors.overlapPercent = "Overlap must be between 0 and 100%";
    }

    const validWaypoints = waypoints.filter(
      (wp) => wp.latitude && wp.longitude
    );

    if (validWaypoints.length < 2) {
      newErrors.waypoints = "At least 2 valid waypoints are required";
    }

    for (const wp of validWaypoints) {
      const lat = parseFloat(wp.latitude);
      const lng = parseFloat(wp.longitude);

      if (isNaN(lat) || lat < -90 || lat > 90) {
        newErrors.waypoints = "Latitude must be between -90 and 90";
      }

      if (isNaN(lng) || lng < -180 || lng > 180) {
        newErrors.waypoints = "Longitude must be between -180 and 180";
      }
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);

    const missionData = {
      name,
      droneId: Number(droneId),
      areaType,
      altitude: Number(altitude),
      overlapPercent: Number(overlapPercent),
      waypoints: validWaypoints.map((wp, i) => ({
        latitude: parseFloat(wp.latitude),
        longitude: parseFloat(wp.longitude),
        sequence: i + 1,
      })),
    };

    try {
      const res = await fetch(`${API_URL}/api/missions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(missionData),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setErrors({ submit: data.error || "Failed to create mission" });
        return;
      }

      setSuccessMessage("Mission planned successfully!");
      setDrones((prev) => prev.filter((d) => d.id !== Number(droneId)));
      setName("");
      setDroneId("");
      setWaypoints([{ latitude: "", longitude: "", sequence: 1 }]);
      setMapCenter([12.9716, 77.5946]); // Reset map center
    } catch {
      setErrors({ submit: "Network error. Please try again." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <h3>Plan New Mission</h3>

      {successMessage && (
        <div
          style={{
            background: "#e6f4ea",
            color: "#1e4620",
            padding: "10px",
            borderRadius: "4px",
            marginBottom: "15px",
          }}
        >
          {successMessage}
        </div>
      )}

      {Object.keys(errors).length > 0 && (
        <div
          style={{
            background: "#fdecea",
            color: "#b71c1c",
            padding: "10px",
            borderRadius: "4px",
            marginBottom: "15px",
          }}
        >
          Please fix the errors below.
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div>
          <label>Mission Name:</label><br />
          <input value={name} onChange={(e) => setName(e.target.value)} />
          {errors.name && (
            <div style={{ color: "red", fontSize: "12px" }}>
              {errors.name}
            </div>
          )}
        </div>

        <div>
          <label>Select Drone:</label><br />
          <select value={droneId} onChange={(e) => setDroneId(e.target.value)}>
            <option value="">-- Select Drone --</option>
            {drones.map((drone) => (
              <option key={drone.id} value={drone.id}>
                {drone.name} ({drone.batteryPercent}% battery)
              </option>
            ))}
          </select>
          {errors.droneId && (
            <div style={{ color: "red", fontSize: "12px" }}>
              {errors.droneId}
            </div>
          )}
        </div>

        <div>
          <label>Flight Altitude (m):</label><br />
          <input
            type="number"
            value={altitude || ""}
            onChange={(e) => setAltitude(Number(e.target.value))}
          />
          {errors.altitude && (
            <div style={{ color: "red", fontSize: "12px" }}>
              {errors.altitude}
            </div>
          )}
        </div>

        <div>
          <label>Overlap Percentage:</label><br />
          <input
            type="number"
            value={overlapPercent || ""}
            onChange={(e) => setOverlapPercent(Number(e.target.value))}
          />
          {errors.overlapPercent && (
            <div style={{ color: "red", fontSize: "12px" }}>
              {errors.overlapPercent}
            </div>
          )}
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
          <p style={{ fontSize: "12px", color: "#666", marginTop: "5px" }}>
            Click on the map below to add waypoints, or enter coordinates manually
          </p>

          {errors.waypoints && (
            <div style={{ color: "red", fontSize: "12px", marginTop: "5px" }}>
              {errors.waypoints}
            </div>
          )}

          {/* Interactive Map */}
          <div style={{ marginTop: "15px", marginBottom: "20px" }}>
            <div style={{ border: "2px solid #ddd", borderRadius: "8px", overflow: "hidden" }}>
              <MapContainer
                center={mapCenter}
                zoom={mapZoom}
                style={{ height: "400px", width: "100%" }}
                scrollWheelZoom={true}
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                
                {/* Map click handler */}
                <MapClickHandler onMapClick={addWaypointFromMap} />
                
                {/* Waypoint markers */}
                {waypoints.map((wp, index) => {
                  if (!wp.latitude || !wp.longitude) return null;
                  
                  const lat = parseFloat(wp.latitude);
                  const lng = parseFloat(wp.longitude);
                  if (isNaN(lat) || isNaN(lng)) return null;
                  
                  return (
                    <Marker
                      key={`${index}-${lat}-${lng}`}
                      position={[lat, lng]}
                      draggable={true}
                      eventHandlers={{
                        dragend: (e) => {
                          const marker = e.target;
                          const position = marker.getLatLng();
                          updateWaypointPosition(index, position.lat, position.lng);
                        },
                      }}
                    >
                      <Popup>
                        Waypoint {wp.sequence || index + 1}
                        <br />
                        Lat: {lat.toFixed(6)}, Lng: {lng.toFixed(6)}
                      </Popup>
                    </Marker>
                  );
                })}
                
                {/* Flight path polyline */}
                {waypoints.filter((wp) => wp.latitude && wp.longitude).length >= 2 && (
                  <Polyline
                    positions={waypoints
                      .filter((wp) => wp.latitude && wp.longitude)
                      .map((wp) => {
                        const lat = parseFloat(wp.latitude);
                        const lng = parseFloat(wp.longitude);
                        return !isNaN(lat) && !isNaN(lng) ? [lat, lng] : null;
                      })
                      .filter((pos) => pos !== null)}
                    color="#2563eb"
                    weight={3}
                    opacity={0.7}
                  />
                )}
              </MapContainer>
            </div>
          </div>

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
                    value={wp.latitude || ""}
                    onChange={(e) =>
                      updateWaypoint(index, "latitude", e.target.value)
                    }
                    placeholder="e.g., 12.9716"
                    style={{ width: "150px", marginLeft: "5px" }}
                  />
                </div>

                <div>
                  <label>Longitude:</label>
                  <input
                    type="number"
                    step="any"
                    value={wp.longitude || ""}
                    onChange={(e) =>
                      updateWaypoint(index, "longitude", e.target.value)
                    }
                    placeholder="e.g., 77.5946"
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

        {errors.submit && (
          <div style={{ color: "red", marginTop: "10px" }}>
            {errors.submit}
          </div>
        )}

        <br />
        <button type="submit" disabled={submitting}>
          {submitting ? "Creating..." : "Create Mission"}
        </button>
      </form>
    </div>
  );
}

// Component to handle map clicks
function MapClickHandler({ onMapClick }) {
  useMapEvents({
    click: (e) => {
      const { lat, lng } = e.latlng;
      onMapClick(lat, lng);
    },
  });
  return null;
}

export default PlanMission;
