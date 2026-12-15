import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { AppShell, Page } from "./components/layout/AppShell";
import { ButtonLink } from "./components/ui/Button";
import { EmptyState, Loading } from "./components/ui/QueryState";

// Each page is its own download, so opening one does not load the others.
const HomePage = lazy(() => import("./features/home/HomePage"));
const LiveMapPage = lazy(() => import("./features/live/LiveMapPage"));
const MissionsPage = lazy(() => import("./features/missions/MissionsPage"));
const MissionDetailPage = lazy(() => import("./features/missions/MissionDetailPage"));
const PlanMissionPage = lazy(() => import("./features/missions/PlanMissionPage"));
const FleetPage = lazy(() => import("./features/drones/FleetPage"));
const AnalyticsPage = lazy(() => import("./features/analytics/AnalyticsPage"));

function NotFoundPage() {
  return (
    <Page>
      <title>Page not found · Drone Survey Ops</title>
      <EmptyState title="This page does not exist">
        <ButtonLink to="/" className="mt-2">
          Go to the home page
        </ButtonLink>
      </EmptyState>
    </Page>
  );
}

export default function App() {
  return (
    <Routes>
      <Route
        index
        element={
          <Suspense fallback={<Loading />}>
            <HomePage />
          </Suspense>
        }
      />
      <Route element={<AppShell />}>
        <Route path="live" element={<LiveMapPage />} />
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
