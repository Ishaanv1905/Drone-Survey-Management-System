import { AREA_TYPES, createMissionSchema, toFieldErrors } from "@drone-survey/shared";
import { Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { Marker, Polyline, useMapEvents } from "react-leaflet";
import { useNavigate } from "react-router-dom";
import { BaseMap } from "../../components/map/BaseMap";
import { numberedIcon } from "../../components/map/icons";
import { Button } from "../../components/ui/Button";
import { ChoiceGroup } from "../../components/ui/ChoiceGroup";
import { SelectField, TextField } from "../../components/ui/Field";
import { humanize } from "../../lib/format";
import { useCreateMission, useDrones } from "../../lib/queries";

const PATTERN_OPTIONS = AREA_TYPES.map((type) => ({ value: type, label: humanize(type) }));

function MapClicks({ onClick }) {
  useMapEvents({ click: (event) => onClick(event.latlng) });
  return null;
}

export default function PlanMissionPage() {
  const navigate = useNavigate();
  const drones = useDrones({ status: "AVAILABLE", limit: 100 });
  const create = useCreateMission();

  const [form, setForm] = useState({
    name: "",
    droneId: "",
    areaType: "GRID",
    altitude: "60",
    overlapPercent: "70",
  });
  const [points, setPoints] = useState([]);
  const [errors, setErrors] = useState({});

  const update = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined, form: undefined }));
  };
  const changePoints = (change) => {
    setPoints(change);
    setErrors((prev) => ({ ...prev, waypoints: undefined, form: undefined }));
  };

  const submit = (event) => {
    event.preventDefault();

    // The same rules as the API, so the form and the server never disagree.
    const result = createMissionSchema.safeParse({
      ...form,
      droneId: Number(form.droneId),
      altitude: Number(form.altitude),
      overlapPercent: Number(form.overlapPercent),
      waypoints: points.map(({ lat, lng }, i) => ({
        latitude: lat,
        longitude: lng,
        sequence: i + 1,
      })),
    });
    if (!result.success) return setErrors(toFieldErrors(result.error));

    create.mutate(result.data, {
      onSuccess: (mission) => navigate(`/missions/${mission.id}`),
      onError: (err) => setErrors({ form: err.message }),
    });
  };

  return (
    <div className="lg:grid lg:h-dvh lg:grid-cols-[24rem_1fr]">
      <form
        noValidate
        onSubmit={submit}
        className="space-y-5 border-r border-line bg-surface p-6 lg:overflow-y-auto"
      >
        <header>
          <h1 className="text-xl font-semibold tracking-tight">Plan a mission</h1>
          <p className="mt-1 text-sm text-muted">
            Click the map to add waypoints. Drag a waypoint to move it.
          </p>
        </header>

        <TextField
          label="Mission name"
          value={form.name}
          error={errors.name}
          onChange={(e) => update("name", e.target.value)}
        />
        <SelectField
          label="Drone"
          value={form.droneId}
          error={errors.droneId}
          hint={drones.data?.drones.length === 0 ? "Every drone is busy or charging." : undefined}
          onChange={(e) => update("droneId", e.target.value)}
        >
          <option value="">Select a drone</option>
          {drones.data?.drones.map((drone) => (
            <option key={drone.id} value={drone.id}>
              {drone.name} ({drone.batteryPercent}% battery)
            </option>
          ))}
        </SelectField>
        <ChoiceGroup
          label="Survey pattern"
          name="areaType"
          options={PATTERN_OPTIONS}
          value={form.areaType}
          onChange={(value) => update("areaType", value)}
        />
        <div className="grid grid-cols-2 gap-4">
          <TextField
            label="Altitude (m)"
            type="number"
            value={form.altitude}
            error={errors.altitude}
            onChange={(e) => update("altitude", e.target.value)}
          />
          <TextField
            label="Overlap (%)"
            type="number"
            value={form.overlapPercent}
            error={errors.overlapPercent}
            onChange={(e) => update("overlapPercent", e.target.value)}
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="text-sm">
            <strong className="tabular-nums">{points.length}</strong> waypoints
          </p>
          <div className="flex gap-1">
            <Button
              variant="ghost"
              icon={Undo2}
              disabled={points.length === 0}
              onClick={() => changePoints((prev) => prev.slice(0, -1))}
            >
              Undo
            </Button>
            <Button
              variant="ghost"
              icon={Trash2}
              disabled={points.length === 0}
              onClick={() => changePoints([])}
            >
              Clear
            </Button>
          </div>
        </div>

        {(errors.waypoints || errors.form) && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-900">
            {errors.waypoints ?? errors.form}
          </p>
        )}
        <Button type="submit" variant="primary" busy={create.isPending} className="w-full">
          Save mission
        </Button>
      </form>

      <div className="h-[28rem] lg:h-full">
        <BaseMap>
          <MapClicks onClick={(point) => changePoints((prev) => [...prev, point])} />
          <Polyline
            positions={points}
            interactive={false}
            pathOptions={{ color: "#c2410c", weight: 3 }}
          />
          {points.map((point, index) => (
            <Marker
              key={index}
              position={point}
              icon={numberedIcon(index + 1)}
              draggable
              eventHandlers={{
                drag: (event) => changePoints((prev) => prev.with(index, event.target.getLatLng())),
              }}
            />
          ))}
        </BaseMap>
      </div>
    </div>
  );
}
