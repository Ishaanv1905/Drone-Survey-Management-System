import { Routes, Route, Navigate } from "react-router-dom";

import Navbar from "./components/Navbar";
import Missions from "./pages/Missions";
import Drones from "./pages/Drones";
<Route path="/drones" element={<Drones />} />
import Analytics from "./pages/Analytics";

function App() {
  return (
    <div>
      {/* This navbar stays on ALL pages */}
      <Navbar />

      {/* Page content changes based on URL */}
      <div style={{ padding: "20px" }}>
        <Routes>
          <Route path="/" element={<Navigate to="/missions" />} />
          <Route path="/missions" element={<Missions />} />
          <Route path="/drones" element={<Drones />} />
          <Route path="/analytics" element={<Analytics />} />
        </Routes>
      </div>
    </div>
  );
}

export default App;
