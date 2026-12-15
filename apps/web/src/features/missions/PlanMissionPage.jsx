import { AREA_TYPES, createMissionSchema, toFieldErrors } from "@drone-survey/shared";
import { Trash2, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Marker, useMapEvents } from "react-leaflet";
import { useNavigate } from "react-router-dom";
import { BaseMap, FitTo } from "../../components/map/BaseMap";
import { DroneMarker } from "../../components/map/DroneMarker";
import { numberedIcon } from "../../components/map/icons";
import { SurveyRoute } from "../../components/map/SurveyRoute";
import { Button } from "../../components/ui/Button";
import { ChoiceGroup } from "../../components/ui/ChoiceGroup";
import { SelectField, TextField } from "../../components/ui/Field";
import { humanize } from "../../lib/format";
import { useCreateMission, useDrones } from "../../lib/queries";
import { PreflightChecks } from "./PreflightChecks";
import { SurveyStats } from "./SurveyStats";
import { useSurveyPlan } from "./useSurveyPlan";

const PATTERN_OPTIONS = AREA_TYPES.map((type) => ({ value: type, label: humanize(type) }));

const PATTERN_HINTS = {
  GRID: "Parallel lanes over the whole area.",
  CROSSHATCH: "Two grids at a right angle, for 3D models. About twice as long.",
  PERIMETER: "One lap along the edge, for fences and boundaries.",
};

function MapClicks({ onClick }) {
  // `wrap` keeps the longitude valid after scrolling around the world.
  useMapEvents({ click: (event) => onClick(toPosition(event.latlng.wrap())) });
  return null;
}

const toPosition = ({ lat, lng }) => ({ latitude: lat, longitude: lng });

// Number("") is 0, which would hide that the field is empty.
const toNumber = (text) => (text.trim() === "" ? undefined : Number(text));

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
  const [boundary, setBoundary] = useState([]);
  const [errors, setErrors] = useState({});

  const mission = useMemo(
    () => ({
      ...form,
      droneId: Number(form.droneId),
      altitude: toNumber(form.altitude),
      overlapPercent: toNumber(form.overlapPercent),
      boundary,
    }),
    [form, boundary],
  );
  const drone = drones.data?.drones.find(({ id }) => id === mission.droneId);
  const { plan, flight, checks, error: planError } = useSurveyPlan(mission, drone);

  const update = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined, form: undefined }));
  };
  const changeBoundary = (change) => {
    setBoundary(change);
    setErrors((prev) => ({ ...prev, boundary: undefined, form: undefined }));
  };

  const submit = (event) => {
    event.preventDefault();

    // The same rules as the API, so the form and the server never disagree.
    const result = createMissionSchema.safeParse(mission);
    if (!result.success) return setErrors(toFieldErrors(result.error));
    if (planError) return; // already on screen
    if (checks?.some(({ ok }) => !ok)) {
      return setErrors({ form: "This drone cannot fly the mission. See the pre-flight checks." });
    }

    create.mutate(result.data, {
      onSuccess: ({ id }) => navigate(`/missions/${id}`),
      onError: (err) => setErrors({ form: err.message }),
    });
  };

  const problem = planError ?? errors.boundary ?? errors.form;

  return (
    <div className="lg:grid lg:h-dvh lg:grid-cols-[24rem_1fr]">
      <title>Plan a mission · Drone Survey Ops</title>
      <form
        noValidate
        onSubmit={submit}
        className="space-y-5 border-r border-line bg-surface p-6 lg:overflow-y-auto"
      >
        <header>
          <h1 className="text-xl font-semibold tracking-tight">Plan a mission</h1>
          <p className="mt-1 text-sm text-muted">
            Click the map to mark the corners of the area, in order. Drag a corner to move it. The
            route is worked out for you.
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
          {drones.data?.drones.map(({ id, name, batteryPercent }) => (
            <option key={id} value={id}>
              {name} ({batteryPercent}% battery)
            </option>
          ))}
        </SelectField>
        <div>
          <ChoiceGroup
            label="Survey pattern"
            name="areaType"
            options={PATTERN_OPTIONS}
            value={form.areaType}
            onChange={(value) => update("areaType", value)}
          />
          <p className="mt-1 text-xs text-muted">{PATTERN_HINTS[form.areaType]}</p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <TextField
            label="Altitude (m)"
            type="number"
            min="10"
            max="120"
            value={form.altitude}
            error={errors.altitude}
            hint="Lower shows more detail"
            onChange={(e) => update("altitude", e.target.value)}
          />
          <TextField
            label="Overlap (%)"
            type="number"
            min="0"
            max="90"
            value={form.overlapPercent}
            error={errors.overlapPercent}
            hint="70 to 80 suits mapping"
            onChange={(e) => update("overlapPercent", e.target.value)}
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="text-sm">
            <strong className="tabular-nums">{boundary.length}</strong>{" "}
            {boundary.length === 1 ? "corner" : "corners"}
          </p>
          <div className="flex gap-1">
            <Button
              variant="ghost"
              icon={Undo2}
              disabled={boundary.length === 0}
              onClick={() => changeBoundary((prev) => prev.slice(0, -1))}
            >
              Undo
            </Button>
            <Button
              variant="ghost"
              icon={Trash2}
              disabled={boundary.length === 0}
              onClick={() => changeBoundary([])}
            >
              Clear
            </Button>
          </div>
        </div>

        {plan && <SurveyStats stats={plan.stats} flight={flight} />}
        {checks && <PreflightChecks checks={checks} />}
        {plan && !drone && (
          <p className="text-sm text-muted">Select a drone to check its battery and range.</p>
        )}
        {problem && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-900">
            {problem}
          </p>
        )}
        <Button type="submit" variant="primary" busy={create.isPending} className="w-full">
          Save mission
        </Button>
      </form>

      <div className="h-[28rem] lg:h-full">
        {/* A double click would add two corners and zoom away from them. */}
        <BaseMap zoom={15} doubleClickZoom={false}>
          <MapClicks onClick={(corner) => changeBoundary((prev) => [...prev, corner])} />
          <SurveyRoute boundary={boundary} waypoints={plan?.waypoints ?? []} />
          {boundary.map((corner, index) => (
            <Marker
              key={index}
              position={[corner.latitude, corner.longitude]}
              icon={numberedIcon(index + 1)}
              alt={`Corner ${index + 1}`}
              draggable
              eventHandlers={{
                drag: ({ target }) =>
                  changeBoundary((prev) => prev.with(index, toPosition(target.getLatLng().wrap()))),
              }}
            />
          ))}
          {drone && <DroneMarker drone={drone} />}
          {drone?.latitude != null && boundary.length === 0 && (
            <FitTo positions={[[drone.latitude, drone.longitude]]} fitKey={drone.id} />
          )}
        </BaseMap>
      </div>
    </div>
  );
}
