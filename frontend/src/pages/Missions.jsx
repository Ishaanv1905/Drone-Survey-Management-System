import { useState } from "react";
import ViewMissions from "../missions/ViewMissions";
import PlanMission from "../missions/PlanMission";

function Missions() {
  // which sub-tab is active inside Missions
  const [activeSubTab, setActiveSubTab] = useState("VIEW");
  
  return (
    <div>
      <h2>Missions</h2>

      {/* Sub-tab buttons */}
      <div style={{ marginBottom: "15px" }}>
        <button
          onClick={() => setActiveSubTab("VIEW")}
          style={{
            marginRight: "10px",
            padding: "8px",
            background: activeSubTab === "VIEW" ? "#2563eb" : "#ccc",
            color: "white",
            border: "none",
          }}
        >
          View Missions
        </button>

        <button
          onClick={() => setActiveSubTab("PLAN")}
          style={{
            padding: "8px",
            background: activeSubTab === "PLAN" ? "#2563eb" : "#ccc",
            color: "white",
            border: "none",
          }}
        >
          Plan Mission
        </button>
      </div>

      {/* Sub-tab content */}
      {activeSubTab === "VIEW" && <ViewMissions />}
      {activeSubTab === "PLAN" && <PlanMission />}
    </div>
  );
}

export default Missions;