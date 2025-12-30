import { Link, useLocation } from "react-router-dom";

function Navbar() {
  const location = useLocation();

  const tabs = [
    { name: "Missions", path: "/missions" },
    { name: "Drones", path: "/drones" },
    { name: "Analytics", path: "/analytics" },
  ];

  return (
    <div
      style={{
        display: "flex",
        gap: "20px",
        padding: "15px",
        background: "#111",
      }}
    >
      {tabs.map((tab) => (
        <Link
          key={tab.path}
          to={tab.path}
          style={{
            textDecoration: "none",
            color: "white",
            padding: "10px 15px",
            background:
              location.pathname === tab.path ? "#2563eb" : "#333",
          }}
        >
          {tab.name}
        </Link>
      ))}
    </div>
  );
}

export default Navbar;
