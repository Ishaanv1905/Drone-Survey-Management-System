import { lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell, Page } from "./components/layout/AppShell";
import { ButtonLink } from "./components/ui/Button";
import { EmptyState } from "./components/ui/QueryState";

// Each page is its own download, so opening one does not load the others.
const MissionsPage = lazy(() => import("./features/missions/MissionsPage"));
const MissionDetailPage = lazy(() => import("./features/missions/MissionDetailPage"));
const PlanMissionPage = lazy(() => import("./features/missions/PlanMissionPage"));
const FleetPage = lazy(() => import("./features/drones/FleetPage"));
const AnalyticsPage = lazy(() => import("./features/analytics/AnalyticsPage"));

function NotFoundPage() {
  return (
    <Page>
      <EmptyState title="This page does not exist">
        <ButtonLink to="/missions" className="mt-2">
          Go to missions
        </ButtonLink>
      </EmptyState>
    </Page>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Navigate to="/missions" replace />} />
        <Route path="missions" element={<MissionsPage />} />
        <Route path="missions/new" element={<PlanMissionPage />} />
        <Route path="missions/:id" element={<MissionDetailPage />} />
        <Route path="fleet" element={<FleetPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
