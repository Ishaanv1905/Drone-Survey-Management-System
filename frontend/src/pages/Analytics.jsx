import { useEffect, useState } from "react";

function Analytics() {
  const [data, setData] = useState(null);

  useEffect(() => {
    fetch("http://localhost:3000/api/analytics")
      .then((res) => res.json())
      .then((data) => setData(data));
  }, []);

  if (!data) return <p>Loading analytics...</p>;

  const { summary, missions } = data;

  return (
    <div>
      <h2>📊 Survey Analytics</h2>

      {/* Summary cards */}
      <div style={{ display: "flex", gap: "20px", marginBottom: "20px" }}>
        <div><strong>Total Missions:</strong> {summary.totalMissions}</div>
        <div><strong>Total Distance:</strong> {summary.totalDistance} m</div>
        <div><strong>Total Area:</strong> {summary.totalArea} sq m</div>
        <div><strong>Total Duration:</strong> {summary.totalDuration} sec</div>
      </div>

      {/* Mission table */}
      <h3>Completed Missions</h3>

      <table border="1" cellPadding="8">
        <thead>
          <tr>
            <th>Mission</th>
            <th>Drone</th>
            <th>Duration (s)</th>
            <th>Distance (m)</th>
            <th>Area</th>
          </tr>
        </thead>
        <tbody>
          {missions.map((m) => (
            <tr key={m.id}>
              <td>{m.name}</td>
              <td>{m.drone?.name}</td>
              <td>{m.surveyReport?.durationSeconds}</td>
              <td>{m.surveyReport?.distanceMeters}</td>
              <td>{m.surveyReport?.areaCovered}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default Analytics;
