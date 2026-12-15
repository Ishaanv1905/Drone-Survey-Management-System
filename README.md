# Drone Survey Ops

[![CI](https://github.com/Ishaanv1905/Drone-Survey-Management-System/actions/workflows/ci.yml/badge.svg)](https://github.com/Ishaanv1905/Drone-Survey-Management-System/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Plan photo surveys from the air, check them against battery and range, and follow the simulated flights live on a map.

![The home page: a field with a planned route, and a drone photographing it lane by lane](docs/images/home.webp)

To map a piece of land from the air, a drone has to photograph every part of it, with enough overlap to stitch the photos together, and still get home before the battery runs out. This app turns the outline of an area into such a flight, refuses the ones that would not make it back, and flies the rest.

The drones are simulated. The route planning, the state machine, the live updates and the recorded telemetry are not.

## Features

- **Route planner.** Click the corners of an area on a map and get a grid, crosshatch or perimeter route. Altitude and overlap decide the spacing of the lanes, the number of photos and the detail in centimetres per pixel. The preview updates while you drag a corner.
- **Pre-flight checks.** A mission is refused if the drone would land with less than 20% battery or fly more than 5 km from its home, with the reason.
- **Live map.** Every drone and open mission on one map, updated over WebSockets, with the path flown so far.
- **Flight recorder.** Position, altitude, speed, battery and signal are stored every two seconds of flight. Any past flight can be replayed by dragging a slider.
- **Reports and analytics.** Flight time, distance, area and photo count per mission, area per week and flight time per drone.
- **Survives restarts.** Stop the server in the middle of a flight and it continues from the same second.

| Plan                                                                       | Follow live                                                   |
| -------------------------------------------------------------------------- | ------------------------------------------------------------- |
| ![Planning a survey of a park](docs/images/planner.webp)                   | ![A flight on the live map](docs/images/live-map.webp)        |
| **Replay**                                                                 | **Look back**                                                 |
| ![The flight recorder of a past mission](docs/images/flight-recorder.webp) | ![Charts of area and flight time](docs/images/analytics.webp) |

The screenshots show the sample data that comes with the project.

## How it works

```mermaid
flowchart LR
  subgraph browser["Dashboard (React)"]
    preview["Live preview"]
    pages["Live map, missions, fleet"]
  end
  subgraph server["API (Express)"]
    routes["REST routes"]
    lifecycle["Mission lifecycle"]
    runner["Flight simulator"]
    realtime["Socket.IO"]
  end
  shared["Shared package<br/>planner, flight model, checks, validation"]
  db[("PostgreSQL")]

  preview --> shared
  routes --> shared
  runner --> shared
  pages -- HTTP --> routes
  routes --> lifecycle
  runner --> lifecycle
  lifecycle --> db
  lifecycle --> realtime
  realtime -- WebSocket --> pages
```

Four decisions shape the code:

1. **One planner for both sides.** The browser and the server import the same planning code. The preview is instant and always matches what gets saved, yet the server never trusts a route sent by a client: it receives only the outline and plans the route itself.
2. **A flight is a pure function of time.** `stateAt(profile, seconds)` gives the position, altitude, speed and battery at any moment. The simulator only moves a clock forward. That is why a flight can continue after a restart, and why it is easy to test.
3. **Every status change goes through one place.** It checks the state machine while holding a lock on the mission's row, then saves the status, the log entry, the drone and the telemetry in one transaction. An abort and a simulation step that arrive together cannot overwrite each other.
4. **Reserving a drone is a conditional update.** Of twenty simultaneous requests for the same drone, exactly one succeeds. There is a test that does this.

More detail: [architecture](docs/architecture.md) and [API reference](docs/api.md).

## Tech stack

| Part     | Used                                                                                                 |
| -------- | ---------------------------------------------------------------------------------------------------- |
| Frontend | React 19, Vite, Tailwind CSS, TanStack Query, Leaflet                                                |
| Backend  | Node.js, Express 5, Socket.IO, Zod, Pino                                                             |
| Data     | PostgreSQL 16 with Prisma                                                                            |
| Tooling  | npm workspaces, Vitest, Testing Library, ESLint, Prettier, Docker Compose (database), GitHub Actions |

TanStack Query holds all server data on the client. Socket events patch its cache, so every page that shows a drone stays in step without extra state management. The charts are a few small components instead of a library.

## Getting started

You need [Node.js](https://nodejs.org) 22.13 or newer and [Docker](https://www.docker.com) for the database.

```sh
git clone https://github.com/Ishaanv1905/Drone-Survey-Management-System.git
cd Drone-Survey-Management-System
npm install
cp apps/api/.env.example apps/api/.env

npm run db:up       # start PostgreSQL in Docker
npm run db:deploy   # create the tables
npm run db:seed     # add four drones and sample missions
npm run dev         # API on :3000, dashboard on :5173
```

Open <http://localhost:5173>. One sample mission is ready to launch: open the live map and press **Start**.

Any other PostgreSQL database works too. Put its URL in `apps/api/.env`. The same file sets `SIM_SPEED`, how many times faster than real time the drones fly (5 by default). Seeding deletes existing data, so it refuses to run against a database that is not on your own machine.

## Tests

```sh
npm test            # everything; needs the database from `npm run db:up`
npm run test:unit   # planner, flight model and dashboard, without a database
npm run lint
```

The API tests start the real server against a separate PostgreSQL database and fly whole missions at high speed. They cover simultaneous requests, aborting in every phase of a flight and restarting the server halfway. CI runs lint, build and tests on Node 22 and 24 for every push to `main` and every pull request.

## Project structure

```text
apps/
  api/                 Express server
    prisma/            database schema, migrations and sample data
    src/modules/       drones, missions, analytics, health: routes and services
    src/simulation/    flight simulator, charging, telemetry, reports
  web/                 React dashboard
    src/features/      one folder per page or topic
    src/components/    reusable UI, map and chart components
packages/
  shared/              code that runs on both sides
    src/survey/        route planner
    src/flight/        flight model and pre-flight checks
docs/                  architecture, API reference, images
```

## Limitations

- The drones are simulated with round figures typical of a small quadcopter, not with the data of a real model. There is no wind and no terrain.
- There are no user accounts. Anyone who can reach the API can use it, so do not put it on the public internet as it is.
- One server runs all the flights. Running several would need a way to divide the missions between them and a shared Socket.IO adapter.

## License

[MIT](LICENSE). Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
