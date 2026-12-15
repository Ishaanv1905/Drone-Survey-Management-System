import { ChartColumn, Drone, Plus, Radar, Route } from "lucide-react";
import { Suspense } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { useLiveUpdates } from "../../lib/queries";
import { useIsConnected } from "../../lib/socket";
import { Loading } from "../ui/QueryState";

const LINKS = [
  { to: "/live", label: "Live", icon: Radar },
  { to: "/missions", label: "Missions", icon: Route, end: true },
  { to: "/missions/new", label: "Plan", icon: Plus },
  { to: "/fleet", label: "Fleet", icon: Drone },
  { to: "/analytics", label: "Analytics", icon: ChartColumn },
];

function ConnectionStatus() {
  const isConnected = useIsConnected();
  return (
    <p role="status" className="flex items-center gap-2 text-xs text-slate-300">
      <span
        className={`size-2 rounded-full ${isConnected ? "bg-green-400" : "animate-pulse bg-amber-400"}`}
        aria-hidden
      />
      {isConnected ? "Live" : "Reconnecting…"}
    </p>
  );
}

export function AppShell() {
  useLiveUpdates();

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[14rem_1fr]">
      <aside className="flex flex-wrap items-center gap-x-6 gap-y-2 bg-night px-4 py-3 text-white lg:sticky lg:top-0 lg:h-dvh lg:flex-col lg:flex-nowrap lg:items-stretch lg:py-5">
        <Link
          to="/"
          className="flex items-center gap-2 text-[0.95rem] font-semibold whitespace-nowrap lg:mb-4 lg:px-1"
        >
          <img src="/favicon.svg" alt="" className="size-7 rounded-md bg-white p-1" />
          Drone Survey Ops
        </Link>
        <nav aria-label="Main" className="order-last w-full lg:order-none">
          <ul className="flex justify-between overflow-x-auto lg:flex-col lg:gap-1">
            {LINKS.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  className="flex items-center gap-1.5 rounded-md px-1.5 py-2 text-sm whitespace-nowrap text-slate-300 hover:bg-white/10 hover:text-white aria-[current=page]:bg-white/15 aria-[current=page]:font-medium aria-[current=page]:text-white lg:gap-2.5 lg:px-3"
                >
                  <Icon className="hidden size-4 sm:block" aria-hidden />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto lg:mt-auto lg:ml-0 lg:px-3">
          <ConnectionStatus />
        </div>
      </aside>

      <main className="min-w-0">
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}

// Standard page padding. Pages that fill the screen with a map skip it.
export function Page({ children }) {
  return <div className="mx-auto max-w-7xl px-4 py-6 lg:px-8 lg:py-8">{children}</div>;
}
