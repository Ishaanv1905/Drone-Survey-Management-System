import { useEffect, useState } from "react";

function Analytics() {
  const [data, setData] = useState(null);

  useEffect(() => {
    fetch("http://localhost:3000/api/analytics")
      .then((res) => res.json())
      .then((data) => setData(data))
      .catch((err) => {
        console.error("Error fetching analytics:", err);
        alert("Failed to load analytics");
      });
  }, []);

  if (!data) return <p>Loading analytics...</p>;

  const { summary, missionsByStatus, allMissions } = data;

  return (
    <div>
      <h2>📊 Survey Analytics</h2>

      {/* Summary cards */}
      <div style={{ display: "flex", gap: "20px", marginBottom: "20px", flexWrap: "wrap" }}>
        <div style={{ padding: "10px", border: "1px solid #ddd", borderRadius: "4px" }}>
          <strong>Completed Missions:</strong> {summary.totalMissions}
        </div>
        <div style={{ padding: "10px", border: "1px solid #ddd", borderRadius: "4px" }}>
          <strong>Total Distance:</strong> {summary.totalDistance} m
        </div>
        <div style={{ padding: "10px", border: "1px solid #ddd", borderRadius: "4px" }}>
          <strong>Total Area:</strong> {summary.totalArea} sq m
        </div>
        <div style={{ padding: "10px", border: "1px solid #ddd", borderRadius: "4px" }}>
          <strong>Total Duration:</strong> {summary.totalDuration} sec
        </div>
      </div>

      {/* Status breakdown */}
      <div style={{ marginBottom: "20px" }}>
        <h3>Mission Status Breakdown</h3>
        <div style={{ display: "flex", gap: "15px", flexWrap: "wrap" }}>
          <div><strong>Planned:</strong> {summary.statusCounts?.PLANNED || 0}</div>
          <div><strong>Running:</strong> {summary.statusCounts?.RUNNING || 0}</div>
          <div><strong>Paused:</strong> {summary.statusCounts?.PAUSED || 0}</div>
          <div><strong>Completed:</strong> {summary.statusCounts?.COMPLETED || 0}</div>
          <div><strong>Aborted:</strong> {summary.statusCounts?.ABORTED || 0}</div>
        </div>
      </div>

      {/* Completed Missions table */}
      <h3>Completed Missions</h3>
      {missionsByStatus?.COMPLETED?.length > 0 ? (
        <table border="1" cellPadding="8" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th>Mission</th>
              <th>Drone</th>
              <th>Duration (s)</th>
              <th>Distance (m)</th>
              <th>Area (sq m)</th>
            </tr>
          </thead>
          <tbody>
            {missionsByStatus.COMPLETED.map((m) => (
              <tr key={m.id}>
                <td>{m.name}</td>
                <td>{m.drone?.name}</td>
                <td>{m.report?.durationSeconds || "N/A"}</td>
                <td>{m.report?.distanceMeters || "N/A"}</td>
                <td>{m.report?.areaCovered || "N/A"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>No completed missions yet.</p>
      )}

      {/* All Missions by Status */}
      <div style={{ marginTop: "30px" }}>
        <h3>All Missions by Status</h3>
        {Object.entries(missionsByStatus || {}).map(([status, missions]) => (
          missions.length > 0 && (
            <div key={status} style={{ marginBottom: "20px" }}>
              <h4>{status} ({missions.length})</h4>
              <table border="1" cellPadding="8" style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th>Mission</th>
                    <th>Drone</th>
                    <th>Status</th>
                    <th>Progress</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {missions.map((m) => (
                    <tr key={m.id}>
                      <td>{m.name}</td>
                      <td>{m.drone?.name}</td>
                      <td>{m.status}</td>
                      <td>{m.progressPercent}%</td>
                      <td>{new Date(m.createdAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ))}
      </div>
    </div>
  );
}

export default Analytics;
