# API reference

The API speaks JSON and runs on <http://localhost:3000> by default. All paths start with `/api`.

## Conventions

**Lists** take `page` (from 1) and `limit` (1 to 100, 10 by default), and come with:

```json
{ "pagination": { "page": 1, "limit": 10, "total": 27, "totalPages": 3 } }
```

**Errors** always have an `error` message that can be shown to a user. Invalid input also lists the fields:

```json
{
  "error": "Mission name is required",
  "details": [{ "field": "name", "message": "Mission name is required" }]
}
```

| Status | Meaning                                                                          |
| ------ | -------------------------------------------------------------------------------- |
| `400`  | The input is not valid, or the area cannot be surveyed                           |
| `404`  | No such mission, drone or route                                                  |
| `409`  | Not possible right now: the drone is busy, or the mission is in the wrong status |
| `503`  | Only from `/api/health`: the database cannot be reached                          |

## Missions

| Method and path                   | Does                                                      |
| --------------------------------- | --------------------------------------------------------- |
| `GET /api/missions`               | Lists missions, newest first, with their drone and report |
| `POST /api/missions`              | Plans a mission and reserves its drone                    |
| `GET /api/missions/:id`           | One mission with its drone, waypoints and report          |
| `GET /api/missions/:id/logs`      | Its status changes, oldest first                          |
| `GET /api/missions/:id/telemetry` | What the drone recorded, oldest first                     |
| `POST /api/missions/:id/start`    | Launches a planned mission                                |
| `POST /api/missions/:id/abort`    | Aborts a flight, or cancels a planned mission             |

`GET /api/missions` can be filtered with one or more statuses, for example `?status=TAKEOFF,IN_PROGRESS`. They are `PLANNED`, `ARMED`, `TAKEOFF`, `IN_PROGRESS`, `RETURNING`, `COMPLETED`, `FAILED` and `ABORTED`.

### Planning a mission

```sh
curl -X POST http://localhost:3000/api/missions \
  -H "Content-Type: application/json" \
  -d '{
    "name": "North field",
    "droneId": 1,
    "areaType": "GRID",
    "altitude": 60,
    "overlapPercent": 70,
    "boundary": [
      { "latitude": 12.9730, "longitude": 77.5950 },
      { "latitude": 12.9730, "longitude": 77.5975 },
      { "latitude": 12.9748, "longitude": 77.5975 },
      { "latitude": 12.9748, "longitude": 77.5950 }
    ]
  }'
```

| Field            | Rules                                                                     |
| ---------------- | ------------------------------------------------------------------------- |
| `name`           | 1 to 100 characters                                                       |
| `droneId`        | A drone that is `AVAILABLE`                                               |
| `areaType`       | `GRID`, `CROSSHATCH` or `PERIMETER`                                       |
| `altitude`       | Whole metres, 10 to 120                                                   |
| `overlapPercent` | Whole number, 0 to 90                                                     |
| `boundary`       | 3 to 100 corners in order, not crossing itself, enclosing 100 m² to 4 km² |

Look up the ID of a drone with `GET /api/drones` first, because it depends on your data.

The answer is `201` with the mission and its waypoints. It is `409` if the drone is taken, or if it would not get back with 20% battery or would have to fly more than 5 km from its home.

### Telemetry

```json
[
  {
    "second": 0,
    "latitude": 12.9716,
    "longitude": 77.5946,
    "altitude": 0,
    "speed": 0,
    "batteryPercent": 100,
    "signalStrength": 100
  }
]
```

`second` counts from the launch in flight time. There is a sample every two seconds and one at the landing.

## Drones

| Method and path                | Does                                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| `GET /api/drones`              | Lists drones, newest first. Filter: `?status=AVAILABLE`                                |
| `POST /api/drones`             | Adds a drone: `name`, `batteryPercent`, and optionally its position                    |
| `PATCH /api/drones/:id/status` | Sets `status` to `AVAILABLE` or `CHARGING`, aborting the drone's mission if it has one |

`IN_MISSION` is only ever set by the server.

## Other

| Method and path      | Does                                                                         |
| -------------------- | ---------------------------------------------------------------------------- |
| `GET /api/analytics` | Totals, missions per status, the last 8 weeks, and the drones that flew most |
| `GET /api/health`    | `200` when the API and its database work, otherwise `503`                    |

## WebSocket events

The server uses [Socket.IO](https://socket.io) on the same port.

| Event               | Direction | Data                                                           |
| ------------------- | --------- | -------------------------------------------------------------- |
| `mission_update`    | to client | `{ missionId, status, progress, flightSeconds, message }`      |
| `drone_update`      | to client | The drone                                                      |
| `drone_created`     | to client | The drone                                                      |
| `mission_telemetry` | to client | `{ missionId, samples }`, only for missions the client watches |
| `watch_mission`     | to server | A mission ID. Starts the telemetry of that mission             |
| `unwatch_mission`   | to server | A mission ID. Stops it                                         |

`message` is only present when the status changed.
