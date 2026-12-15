import { useEffect, useState } from "react";
import { MISSION_STATUSES } from "@drone-survey/shared";
import { API_URL } from "../config";

// How many missions the tables show. The totals always cover every mission.
const TABLE_LIMIT = 100;

async function getJson(path) {
  const res = await fetch(`${API_URL}${path}`);
  if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
  return res.json();
}

function Analytics() {
  const [data, setData] = useState(null);

  useEffect(() => {
    Promise.all([getJson("/api/analytics"), getJson(`/api/missions?limit=${TABLE_LIMIT}`)])
      .then(([summary, { missions, pagination }]) =>
        setData({ summary, missions, total: pagination.total }),
      )
      .catch((err) => {
        console.error("Error fetching analytics:", err);
        alert("Failed to load analytics");
      });
  }, []);

  if (!data) return <p style={{ padding: "24px" }}>Loading analytics...</p>;

  const { summary, missions, total } = data;
  const missionsByStatus = Object.fromEntries(
    MISSION_STATUSES.map((status) => [status, missions.filter((m) => m.status === status)]),
  );

  return (
    <div style={page}>
      <h2 style={{ marginBottom: "24px" }}>📊 Survey Analytics</h2>

      {/* KPI CARDS */}
      <div style={kpiGrid}>
        <KpiCard title="Completed Missions" value={summary.completedMissions} color="#2563eb" />
        <KpiCard title="Total Distance (m)" value={summary.totalDistanceMeters} color="#0d9488" />
        <KpiCard title="Total Area (sq m)" value={summary.totalAreaCovered} color="#7c3aed" />
        <KpiCard title="Total Duration (s)" value={summary.totalDurationSeconds} color="#ca8a04" />
      </div>

      {/* STATUS BREAKDOWN */}
      <div style={section}>
        <h3 style={sectionTitle}>Mission Status</h3>
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
          {Object.entries(summary.statusCounts).map(([status, count]) => (
            <span key={status} style={{ ...statusPill, background: statusColor(status) }}>
              {status} · {count}
            </span>
          ))}
        </div>
      </div>

      {total > TABLE_LIMIT && (
        <p style={{ color: "#6b7280" }}>
          The tables below show the latest {TABLE_LIMIT} of {total} missions.
        </p>
      )}

      {/* COMPLETED MISSIONS */}
      <div style={section}>
        <h3 style={sectionTitle}>Completed Missions</h3>

        {missionsByStatus.COMPLETED.length > 0 ? (
          <table style={table}>
            <thead>
              <tr>
                <th style={th}>#</th>
                <th style={th}>Mission</th>
                <th style={th}>Drone</th>
                <th style={th}>Duration (s)</th>
                <th style={th}>Distance (m)</th>
                <th style={th}>Area (sq m)</th>
              </tr>
            </thead>
            <tbody>
              {missionsByStatus.COMPLETED.map((m, index) => (
                <tr key={m.id} style={tr}>
                  <td style={tdMuted}>{index + 1}</td>
                  <td>{m.name}</td>
                  <td>{m.drone?.name || "-"}</td>
                  <td>{m.report?.durationSeconds ?? "N/A"}</td>
                  <td>{m.report?.distanceMeters ?? "N/A"}</td>
                  <td>{m.report?.areaCovered ?? "N/A"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p style={{ color: "#6b7280" }}>No completed missions yet.</p>
        )}
      </div>

      {/* ALL MISSIONS */}
      <div style={section}>
        <h3 style={sectionTitle}>All Missions</h3>

        {Object.entries(missionsByStatus).map(
          ([status, missions]) =>
            missions.length > 0 && (
              <div key={status} style={{ marginBottom: "32px" }}>
                <h4 style={{ marginBottom: "8px", color: "#374151" }}>
                  {status} ({missions.length})
                </h4>

                <table style={table}>
                  <thead>
                    <tr>
                      <th style={th}>#</th>
                      <th style={th}>Mission</th>
                      <th style={th}>Drone</th>
                      <th style={th}>Status</th>
                      <th style={th}>Progress</th>
                      <th style={th}>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {missions.map((m, index) => (
                      <tr key={m.id} style={tr}>
                        <td style={tdMuted}>{index + 1}</td>
                        <td>{m.name}</td>
                        <td>{m.drone?.name || "-"}</td>
                        <td>
                          <span style={{ ...statusPill, background: statusColor(m.status) }}>
                            {m.status}
                          </span>
                        </td>
                        <td>{m.progressPercent}%</td>
                        <td>{new Date(m.createdAt).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ),
        )}
      </div>
    </div>
  );
}

/* ---------- COMPONENTS ---------- */

function KpiCard({ title, value, color }) {
  return (
    <div style={{ ...kpiCard, borderLeft: `5px solid ${color}` }}>
      <div style={{ fontSize: "28px", fontWeight: 700, color }}>{value}</div>
      <div style={{ color: "#6b7280", marginTop: "4px" }}>{title}</div>
    </div>
  );
}

/* ---------- STYLES ---------- */

const page = {
  padding: "28px",
  maxWidth: "1200px",
  margin: "0 auto",
  background: "#f9fafb",
};

const section = {
  marginBottom: "36px",
};

const sectionTitle = {
  marginBottom: "12px",
};

const kpiGrid = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
  gap: "16px",
  marginBottom: "36px",
};

const kpiCard = {
  background: "#ffffff",
  padding: "18px",
  borderRadius: "10px",
  boxShadow: "0 6px 18px rgba(0,0,0,0.06)",
};

const table = {
  width: "100%",
  borderCollapse: "collapse",
  background: "#ffffff",
  borderRadius: "10px",
  overflow: "hidden",
  boxShadow: "0 4px 14px rgba(0,0,0,0.06)",
};

const th = {
  background: "#e5e7eb", // darker header
  textAlign: "left",
  padding: "12px",
  fontSize: "13px",
  color: "#1f2937",
  textTransform: "uppercase",
  letterSpacing: "0.06em",
};

const tr = {
  borderBottom: "1px solid #e5e7eb",
};

const tdMuted = {
  color: "#6b7280",
  fontWeight: 500,
};

const statusPill = {
  padding: "4px 10px",
  borderRadius: "999px",
  fontSize: "12px",
  fontWeight: 600,
};

/* ---------- HELPERS ---------- */

function statusColor(status) {
  switch (status) {
    case "COMPLETED":
      return "#bbf7d0";
    case "IN_PROGRESS":
      return "#bfdbfe";
    case "ARMED":
      return "#ddd6fe";
    case "TAKEOFF":
      return "#c7d2fe";
    case "RETURNING":
      return "#fde68a";
    case "FAILED":
      return "#fecdd3";
    case "ABORTED":
      return "#fecaca";
    default:
      return "#e5e7eb";
  }
}

export default Analytics;
