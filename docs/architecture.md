# Architecture

How Drone Survey Ops is put together, and why. The [README](../README.md) has the short version.

- [Overview](#overview)
- [Planning a route](#planning-a-route)
- [The flight model](#the-flight-model)
- [Life of a mission](#life-of-a-mission)
- [Concurrency](#concurrency)
- [The simulator](#the-simulator)
- [Live updates](#live-updates)
- [Data model](#data-model)
- [The dashboard](#the-dashboard)

## Overview

The repository is an npm workspace with three packages:

| Package           | Role                                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| `packages/shared` | Pure functions: route planner, flight model, pre-flight checks, mission state machine, validation schemas. No I/O. |
| `apps/api`        | Express server, flight simulator and database access.                                                              |
| `apps/web`        | React dashboard.                                                                                                   |

Both apps depend on `shared`, and never on each other. ESLint allows the shared code to use only globals that exist in Node _and_ in browsers.

In the API, `server.js` creates every part and passes it what it needs. Services do not import the database client or Socket.IO themselves, so the dependencies are visible in one file and a test can replace any of them.

## Planning a route

`planSurvey` in [`packages/shared/src/survey`](../packages/shared/src/survey) turns an outline, an altitude and an overlap into waypoints.

1. **Project.** GPS positions become metres east and north of the first corner. On an area of at most 4 km² the curve of the Earth does not matter.
2. **Check the outline.** It may not cross itself, and its size has to be within limits.
3. **Size a photo.** The model is a 1-inch, 20-megapixel camera looking straight down. By similar triangles, at 60 m one photo covers 90 × 60 m of ground at 1.6 cm per pixel.
4. **Space the lanes.** With 70% overlap, each lane may add 30% of a photo's width.
5. **Pick a direction.** Turning costs time, so the lanes run in the direction in which the area is narrowest to cross. That direction always runs along an edge of the convex hull, so only those need checking.
6. **Draw the lanes.** The area is rotated until the lanes are horizontal, which keeps the arithmetic simple, and the result is rotated back. A lane is long enough to cover slanted edges, which is why lanes can stick out of the outline a little.

A crosshatch adds a second set of lanes at a right angle. A perimeter survey is one lap along the outline, and does not photograph the middle.

The share of the area that is covered is measured on a grid of sample points rather than by merging polygons. That is an estimate, but short and sturdy.

## The flight model

`createFlightProfile` turns a route into a list of legs: arming, climbing, flying out, the survey, flying back and landing. Each leg has a constant speed and a constant battery use. `stateAt(profile, seconds)` finds the current leg and works out where the drone is on it.

It has no memory. The same profile and the same second always give the same state, which makes several things easy:

- The server saves one number per flight, `flightSeconds`, and can continue from it after a restart.
- The pre-flight checks know the exact flight time and battery use before launch.
- The report of a finished mission agrees with its plan.
- The sample data, the replayable demo on the home page and the tests all use the same function.

The speeds and the battery use are round numbers typical of a small survey quadcopter. They are constants at the top of [`flightProfile.js`](../packages/shared/src/flight/flightProfile.js).

## Life of a mission

```mermaid
stateDiagram-v2
  [*] --> PLANNED
  PLANNED --> ARMED: start
  ARMED --> TAKEOFF
  TAKEOFF --> IN_PROGRESS
  IN_PROGRESS --> RETURNING
  RETURNING --> COMPLETED
  PLANNED --> ABORTED: cancel
  ARMED --> ABORTED: abort
  TAKEOFF --> ABORTED: abort
  IN_PROGRESS --> ABORTED: abort
  RETURNING --> ABORTED: abort
  COMPLETED --> [*]
  ABORTED --> [*]
```

Any status in flight can also end in `FAILED`, if the simulator cannot save progress for 30 seconds.

Every change goes through `transition` in [`missions.lifecycle.js`](../apps/api/src/modules/missions/missions.lifecycle.js), whether a person or the simulator asked for it. In a single transaction it locks the mission, checks that the change is allowed, and saves the new status, a log entry, the drone, the new telemetry and, at the end, the report. Dashboards hear about it only after the commit, so they never show something that was rolled back.

A mission holds its drone from the moment it is planned until it ends.

## Concurrency

**Two people plan a mission with the same drone.** The service does not read the drone's status and then decide, because both requests could read "available" before either of them writes. Instead it runs one conditional update: set the drone to `IN_MISSION` _where_ it is still `AVAILABLE`. PostgreSQL applies the two updates one after the other, the second matches no row, and that request gets a `409 Conflict`.

**An abort arrives during a simulation step.** Both lock the mission's row with `SELECT … FOR UPDATE`, so the second waits for the first and then sees its result. A step that finds the mission aborted throws a conflict and the simulator stops that flight. No late step can bring an aborted mission back to life.

## The simulator

[`MissionRunner`](../apps/api/src/simulation/missionRunner.js) keeps one timer per flight. Each step moves the clock forward, saves the result, and only then sets the timer for the next step, so steps of one flight never overlap, however slow the database is.

- **Temporary errors** are retried. A step is a single transaction, so repeating it is safe.
- **A watchdog** marks a mission as failed when nothing has been saved for 30 seconds.
- **On startup**, missions that were in flight are picked up from their saved second.
- **On shutdown**, the server stops accepting requests, waits for running steps to be saved and then closes the database connection.

Charging works in a similar way: one timer adds a percent to every charging drone, and the battery level in the database is the only state.

`SIM_SPEED` changes how much flight time passes per step. Telemetry is sampled every two seconds of _flight_ time, so a recording has the same detail at any speed.

## Live updates

| Event               | Goes to                            | Content                                   |
| ------------------- | ---------------------------------- | ----------------------------------------- |
| `mission_update`    | every dashboard                    | status, progress, message when it changed |
| `drone_update`      | every dashboard                    | the drone                                 |
| `drone_created`     | every dashboard                    | the drone                                 |
| `mission_telemetry` | dashboards that watch that mission | the new samples                           |

The first three are small and every page needs them. Telemetry is only useful to a page that draws the flight, so a page asks for it with `watch_mission` and joins a Socket.IO room for that mission.

WebSocket messages can get lost, for example while a laptop sleeps. Two rules keep the dashboard correct anyway:

- After every reconnect, all data is fetched again.
- Samples are numbered by their second of flight. If the next one does not follow on the last one known, the recording is fetched again instead of drawing a line across the gap.

## Data model

```mermaid
erDiagram
  Drone ||--o{ Mission : flies
  Mission ||--o{ Waypoint : "follows"
  Mission ||--o{ MissionLog : "keeps"
  Mission ||--o{ TelemetrySample : "records"
  Mission ||--o| SurveyReport : "ends with"
  Drone {
    string name
    enum status
    int batteryPercent
    float latitude
    float longitude
  }
  Mission {
    string name
    enum status
    json boundary
    int altitude
    int overlapPercent
    float flightSeconds
    int plannedSeconds
  }
  TelemetrySample {
    int missionId PK
    int second PK
    float altitude
    float speed
    int batteryPercent
  }
  SurveyReport {
    int durationSeconds
    float distanceMeters
    float areaCovered
    int photoCount
  }
```

- `TelemetrySample` uses the mission and the second as its primary key. That gives the index every query needs, and makes it impossible to record the same moment twice.
- `boundary` is JSON because it is always read and written as a whole.
- A mission stores the home position and battery of its drone at planning time, so its flight can be worked out again later even if the drone has moved since.

Analytics are calculated by PostgreSQL with `GROUP BY` and `generate_series`. The server never loads the missions to add them up.

## The dashboard

Each page is a folder in [`src/features`](../apps/web/src/features) and is downloaded when it is first opened. [`queries.js`](../apps/web/src/lib/queries.js) holds every request and change. Socket events patch the same cache, so a page does not know whether its data came from a request or an event.

Forms check their input with the schemas of the shared package, so the message next to a field is the same one the API would send.

The home page works without the API. Its demo runs the planner and the flight model in the browser, on a drawing measured in metres.
