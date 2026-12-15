import { BATTERY_RESERVE, FLIGHT, MAX_RANGE_METERS } from "@drone-survey/shared";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ButtonLink } from "../../components/ui/Button";
import { formatArea, formatDistance, formatDuration, formatNumber } from "../../lib/format";
import { FlightDemo } from "./FlightDemo";
import { useDemoPlan } from "./useDemoFlight";

const SOURCE_URL = "https://github.com/Ishaanv1905/Drone-Survey-Management-System";

const HOME_PAD = { x: 655, y: 505 };
const FIELD = [
  { x: 668, y: 96 },
  { x: 902, y: 72 },
  { x: 964, y: 300 },
  { x: 846, y: 452 },
  { x: 690, y: 372 },
];
const SETTINGS = { areaType: "GRID", altitude: 80, overlapPercent: 70 };

export default function HomePage() {
  const [corners, setCorners] = useState(FIELD);
  const [settings, setSettings] = useState(SETTINGS);
  const demo = useDemoPlan({ corners, home: HOME_PAD, ...settings });

  return (
    <div className="bg-white">
      <title>Drone Survey Ops: plan and fly drone surveys</title>
      <SiteHeader />
      <main>
        <div className="mx-auto grid max-w-6xl items-end gap-x-12 gap-y-5 px-5 pt-8 pb-8 lg:grid-cols-[1.25fr_1fr] lg:px-8 lg:pt-12 lg:pb-10">
          <h1 className="font-display text-4xl leading-[1.08] font-bold text-balance sm:text-5xl">
            Outline a field. Watch a drone survey it.
          </h1>
          <div>
            <p className="text-pretty">
              Drone Survey Ops plans photo surveys from the air. Mark the corners of an area, and it
              works out the route, checks that the battery will last, and flies a simulated drone
              that you can follow live on a map.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <ButtonLink to="/missions/new" variant="primary">
                Plan a mission
              </ButtonLink>
              <ButtonLink to="/live">Open the live map</ButtonLink>
            </div>
          </div>
        </div>

        <FlightDemo
          demo={demo}
          home={HOME_PAD}
          corners={corners}
          isUntouched={corners === FIELD}
          settings={settings}
          onCorners={setCorners}
          onSettings={setSettings}
        />

        <Steps demo={demo} cornerCount={corners.length} />
        <Pages />
        <Honesty />
      </main>
      <SiteFooter />
    </div>
  );
}

function SiteHeader() {
  return (
    <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 lg:px-8">
      <p className="flex items-center gap-2 font-semibold">
        <img src="/favicon.svg" alt="" className="size-7" />
        Drone Survey Ops
      </p>
      <nav aria-label="Main" className="flex items-center gap-5 text-sm">
        <Link to="/missions" className="hover:underline">
          Missions
        </Link>
        <Link to="/fleet" className="hover:underline">
          Fleet
        </Link>
        <Link to="/analytics" className="hidden hover:underline sm:block">
          Analytics
        </Link>
        <a href={SOURCE_URL} className="hidden hover:underline sm:block">
          Source code
        </a>
      </nav>
    </header>
  );
}

// How a mission goes, told with the numbers of the survey drawn above.
function Steps({ demo, cornerCount }) {
  const { stats, profile, checks } = demo;
  const isSafe = checks?.every(({ ok }) => ok);

  const steps = [
    {
      title: "Draw the area",
      fact: stats && formatArea(stats.area),
      note: `${cornerCount} corners, ${stats ? formatNumber(stats.laneCount) : "–"} lanes`,
      text: "Click its corners on the map. The app finds the direction with the fewest turns and fills the area with lanes, close enough for the photos to overlap.",
    },
    {
      title: "Check the flight",
      fact: profile && `${Math.ceil(profile.batteryUsed)}% battery`,
      note: profile && (isSafe ? "Safe to fly" : "Not safe to fly"),
      text: `A drone has to land with ${BATTERY_RESERVE}% to spare and stay within ${MAX_RANGE_METERS / 1000} km of its home. If it cannot, the mission is refused and you see why.`,
    },
    {
      title: "Follow it live",
      fact: profile && formatDuration(profile.durationSeconds),
      note: profile && `${formatDistance(profile.distanceMeters)} flown`,
      text: "Press Start, and position, altitude, speed and battery arrive on the live map every second. You can abort at any moment.",
    },
    {
      title: "Read the report",
      fact: stats && `${formatNumber(stats.photoCount)} photos`,
      note: stats && `${formatNumber(stats.groundSampleCm, 1)} cm of ground per pixel`,
      text: "Every finished mission has a report and a recording, so you can replay the flight and see where the drone was at any moment.",
    },
  ];

  return (
    <section className="mx-auto max-w-6xl px-5 py-16 lg:px-8 lg:py-20">
      <h2 className="max-w-2xl font-display text-2xl font-bold text-balance sm:text-3xl">
        From an outline to a report
      </h2>
      <p className="mt-3 max-w-[60ch] text-muted">
        The figures below belong to the field you see above. Change it, and they change too.
      </p>
      <ol className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map(({ title, fact, note, text }) => (
          <li key={title} className="border-t-2 border-ink pt-4">
            <h3 className="font-semibold">{title}</h3>
            <p className="mt-4 font-display text-2xl font-bold tabular-nums">{fact || "–"}</p>
            <p className="text-sm text-muted tabular-nums">{note || "–"}</p>
            <p className="mt-4 text-sm leading-relaxed text-pretty">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

const PAGES = [
  ["/live", "Live map", "Every drone and open mission on one map, with the paths flown so far."],
  ["/missions/new", "Plan", "Draw an area, pick a drone and settings, and save the mission."],
  [
    "/missions",
    "Missions",
    "Start, abort and look back at missions. Open one to replay its flight.",
  ],
  ["/fleet", "Fleet", "Add drones, see their batteries, and send them to charge."],
  ["/analytics", "Analytics", "Area covered per week, flight time per drone and all the totals."],
];

function Pages() {
  return (
    <section className="bg-[#e9efdb]">
      <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-8 px-5 py-16 lg:grid-cols-[1fr_2fr] lg:px-8 lg:py-20">
        <div>
          <h2 className="font-display text-2xl font-bold text-balance sm:text-3xl">
            Find your way around
          </h2>
          <p className="mt-3 max-w-[45ch] text-pretty">
            New here? With the sample data loaded, one mission is ready to launch. Open the live map
            and press Start.
          </p>
        </div>
        <ul className="divide-y divide-ink/20 border-y border-ink/20">
          {PAGES.map(([to, name, text]) => (
            <li key={to}>
              <Link
                to={to}
                className="group grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[9rem_1fr] sm:items-baseline"
              >
                <span className="font-semibold underline decoration-ink/30 underline-offset-4 group-hover:decoration-ink">
                  {name}
                </span>
                <span className="text-sm">{text}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Honesty() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-16 lg:px-8 lg:py-20">
      <h2 className="font-display text-2xl font-bold text-balance sm:text-3xl">
        What is real, and what is simulated
      </h2>
      <div className="mt-8 grid gap-x-12 gap-y-8 md:grid-cols-2">
        <div>
          <h3 className="font-semibold">Real</h3>
          <p className="mt-2 max-w-[60ch] leading-relaxed text-pretty">
            The planning. Lanes, photo sizes, overlap and coverage follow from the geometry of a
            20-megapixel camera. The server repeats every calculation before it saves a mission, and
            a flight in progress survives a restart of the server.
          </p>
        </div>
        <div>
          <h3 className="font-semibold">Simulated</h3>
          <p className="mt-2 max-w-[60ch] leading-relaxed text-pretty">
            The drones. They cruise at {FLIGHT.cruiseSpeed} m/s and use battery like a typical small
            quadcopter, not like one particular model. There is no wind, and time runs faster than
            it really would. The sample missions are made up, but flown with the same model.
          </p>
        </div>
      </div>
    </section>
  );
}

function SiteFooter() {
  return (
    <footer className="bg-night text-slate-300">
      <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-x-8 gap-y-2 px-5 py-8 text-sm lg:px-8">
        <p>Built by Ishaan Verma. Open source under the MIT licence.</p>
        <a href={SOURCE_URL} className="text-white underline underline-offset-4">
          Source code on GitHub
        </a>
      </div>
    </footer>
  );
}
