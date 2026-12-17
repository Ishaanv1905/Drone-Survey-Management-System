import { AREA_TYPES } from "@drone-survey/shared";
import { Pause, Play, RotateCcw } from "lucide-react";
import { useId, useRef } from "react";
import { ChoiceGroup } from "../../components/ui/ChoiceGroup";
import { formatDuration, formatNumber, humanize } from "../../lib/format";
import { Landscape } from "./Landscape";
import { droneAt, LAND, usePlayback } from "./useDemoFlight";

const PATTERNS = AREA_TYPES.map((type) => ({ value: type, label: humanize(type) }));
const PLAYBACK_SPEED = 20; // times faster than the flight would really be
const KEY_STEP = 10; // metres per press of an arrow key
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const toPoints = (points) => points.map(({ x, y }) => `${x},${y}`).join(" ");

// A survey that visitors can reshape and replay. The route and all the numbers
// come from the planner and the flight model of the app itself.
export function FlightDemo({ demo, home, corners, isUntouched, settings, onCorners, onSettings }) {
  const { error, profile } = demo;
  const playback = usePlayback((profile?.durationSeconds ?? 60) / PLAYBACK_SPEED);
  const seconds = error ? 0 : playback.progress * profile.durationSeconds;
  const drone = error ? null : droneAt(profile, seconds);
  const set = (field) => (value) => onSettings({ ...settings, [field]: value });

  return (
    <div>
      <div className="relative h-[24rem] overflow-hidden sm:h-[28rem] lg:h-[clamp(28rem,58dvh,34rem)]">
        {/* Always as tall as its box, so that no corner of the field is ever cut
            off. Narrow screens crop the sides, wide ones show more land. */}
        <svg
          viewBox={`0 0 ${LAND.width} ${LAND.height}`}
          className="absolute left-1/2 h-full w-auto max-w-none -translate-x-1/2 overflow-visible select-none"
          style={{ aspectRatio: `${LAND.width} / ${LAND.height}` }}
          role="group"
          aria-label="A field being surveyed by a drone"
        >
          <Landscape />
          <HomePad {...home} />
          {demo.route && (
            <SurveyDrawing demo={demo} corners={corners} seconds={seconds} drone={drone} />
          )}
          <polygon
            points={toPoints(corners)}
            fill="none"
            stroke="#fff"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {isUntouched && (
            <text
              x={corners[0].x - 22}
              y={corners[0].y + 6}
              textAnchor="end"
              className="fill-white text-[19px] font-semibold"
              aria-hidden
            >
              Drag a corner
            </text>
          )}
          {drone && <DroneShape {...drone} />}
          {corners.map((corner, index) => (
            <Corner
              key={index}
              number={index + 1}
              corner={corner}
              onMove={(next) => onCorners(corners.with(index, next))}
            />
          ))}
        </svg>
        {error && (
          <p
            role="alert"
            className="absolute inset-x-4 top-4 mx-auto w-fit rounded-md bg-white px-4 py-2 text-sm font-medium text-red-800 shadow-lg"
          >
            {error}
          </p>
        )}
      </div>

      <div className="bg-night text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3 lg:px-8">
          <PlayButton playback={playback} disabled={Boolean(error)} />
          <input
            type="range"
            aria-label="Moment in the flight"
            aria-valuetext={`${formatDuration(seconds)} into the flight`}
            min="0"
            max="1"
            step="0.005"
            value={playback.progress}
            disabled={Boolean(error)}
            onChange={(e) => playback.seek(Number(e.target.value))}
            className="h-8 min-w-32 flex-1 accent-[#ff8a4c]"
          />
          <dl className="flex w-full justify-between gap-4 text-sm sm:w-auto sm:justify-start sm:gap-7">
            <Reading label="Time" value={formatClock(seconds)} />
            <Reading label="Altitude" value={`${formatNumber(drone?.altitude ?? 0)} m`} />
            <Reading label="Speed" value={`${formatNumber(drone?.speed ?? 0)} m/s`} />
            <Reading label="Battery" value={drone ? `${drone.batteryPercent}%` : "–"} />
          </dl>
        </div>
      </div>

      <div className="border-b border-line bg-white">
        <div className="mx-auto grid max-w-6xl items-start gap-x-10 gap-y-5 px-5 py-5 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1.5fr] lg:px-8">
          <ChoiceGroup
            label="Survey pattern"
            name="demo-pattern"
            options={PATTERNS}
            value={settings.areaType}
            onChange={set("areaType")}
          />
          <Slider
            label="Altitude"
            unit=" m"
            min={40}
            max={120}
            value={settings.altitude}
            onChange={set("altitude")}
          />
          <Slider
            label="Photo overlap"
            unit="%"
            min={40}
            max={85}
            value={settings.overlapPercent}
            onChange={set("overlapPercent")}
          />
          <p className="text-sm text-pretty text-muted sm:self-center">
            Try it: drag a corner of the field or change the settings. This is the app’s own
            planner, running in your browser.
          </p>
        </div>
      </div>
    </div>
  );
}

function formatClock(seconds) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function PlayButton({ playback, disabled }) {
  const [Icon, label] = playback.isPlaying
    ? [Pause, "Pause"]
    : playback.progress >= 1
      ? [RotateCcw, "Fly again"]
      : [Play, "Play"];
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={playback.toggle}
      className="inline-flex w-32 items-center justify-center gap-2 rounded-md bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-slate-200 disabled:opacity-50"
    >
      <Icon className="size-4" aria-hidden />
      {label}
    </button>
  );
}

function Reading({ label, value }) {
  return (
    <div className="sm:w-16">
      <dt className="text-xs text-slate-300">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function Slider({ label, unit, value, onChange, ...range }) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        <output htmlFor={id} className="tabular-nums">
          {value}
          {unit}
        </output>
      </div>
      <input
        id={id}
        type="range"
        step="5"
        value={value}
        aria-valuetext={`${value}${unit}`}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 h-8 w-full accent-accent"
        {...range}
      />
    </div>
  );
}

/* ---------- The drawing, in metres ---------- */

function SurveyDrawing({ demo, corners, seconds, drone }) {
  const clipId = useId();
  const { survey, route, photo } = demo;

  // The part of the survey flown so far, with the last leg cut off at the drone.
  const flown = survey
    .filter(({ startsAt }) => startsAt < seconds)
    .map(({ from, to, startsAt, seconds: duration, isLane }) => {
      const share = Math.min(1, (seconds - startsAt) / duration);
      return {
        isLane,
        from,
        to: { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share },
      };
    });
  const current = flown.at(-1);
  const isSurveying = drone.phase === "IN_PROGRESS" && current?.isLane;
  const heading =
    current && (Math.atan2(drone.y - current.from.y, drone.x - current.from.x) * 180) / Math.PI;

  return (
    <g aria-hidden>
      <clipPath id={clipId}>
        <polygon points={toPoints(corners)} />
      </clipPath>
      {/* Each pass adds a little white, so that overlapping photos add up. */}
      <g clipPath={`url(#${clipId})`} stroke="#fff" strokeOpacity="0.16" strokeWidth={photo.width}>
        {flown.map(
          ({ from, to, isLane }, i) =>
            isLane && <line key={i} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />,
        )}
      </g>
      <polyline
        points={toPoints(route)}
        fill="none"
        stroke="#14202f"
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />
      {flown.length > 0 && (
        <polyline
          points={toPoints([flown[0].from, ...flown.map(({ to }) => to)])}
          fill="none"
          stroke="#e8530e"
          strokeWidth="3.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      {isSurveying && (
        <rect
          x={-photo.length / 2}
          y={-photo.width / 2}
          width={photo.length}
          height={photo.width}
          transform={`translate(${drone.x} ${drone.y}) rotate(${heading})`}
          fill="#fff"
          fillOpacity="0.25"
          stroke="#fff"
          strokeWidth="1.5"
        />
      )}
    </g>
  );
}

function HomePad({ x, y }) {
  return (
    <g aria-hidden transform={`translate(${x} ${y})`}>
      <circle r="19" fill="#14202f" opacity="0.85" />
      <path d="M-6 -8V8M6 -8V8M-6 0H6" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
    </g>
  );
}

// The shadow falls further from the drone the higher it flies.
function DroneShape({ x, y, altitude }) {
  const offset = altitude * 0.3;
  return (
    <g aria-hidden transform={`translate(${x} ${y})`}>
      <use href="#demo-drone" transform={`translate(${offset} ${offset})`} opacity="0.28" />
      <g id="demo-drone" stroke="#14202f" strokeWidth="4.5" strokeLinecap="round">
        <path d="M-12 -12L12 12M12 -12L-12 12" />
        {[-1, 1].flatMap((i) =>
          [-1, 1].map((j) => (
            <circle key={`${i}${j}`} cx={i * 14} cy={j * 14} r="8" fill="#fff" strokeWidth="2.5" />
          )),
        )}
        <circle r="6" fill="#e8530e" strokeWidth="2.5" />
      </g>
    </g>
  );
}

function Corner({ number, corner, onMove }) {
  const ref = useRef(null);
  const moveTo = (x, y) =>
    onMove({
      x: clamp(Math.round(x), 20, LAND.width - 20),
      y: clamp(Math.round(y), 20, LAND.height - 20),
    });

  const drag = (event) => {
    if (!ref.current.hasPointerCapture(event.pointerId)) return;
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      ref.current.ownerSVGElement.getScreenCTM().inverse(),
    );
    moveTo(x, y);
  };

  const nudge = (event) => {
    const [dx, dy] = ARROWS[event.key] ?? [];
    if (dx === undefined) return;
    event.preventDefault(); // do not scroll the page
    moveTo(corner.x + dx * KEY_STEP, corner.y + dy * KEY_STEP);
  };

  return (
    <g
      ref={ref}
      tabIndex={0}
      role="button"
      aria-label={`Corner ${number} of the field. Move it with the arrow keys.`}
      transform={`translate(${corner.x} ${corner.y})`}
      onPointerDown={(event) => ref.current.setPointerCapture(event.pointerId)}
      onPointerMove={drag}
      onKeyDown={nudge}
      className="group cursor-grab touch-none outline-none active:cursor-grabbing"
    >
      <circle r="26" fill="transparent" />
      <circle
        r="11"
        fill="#fff"
        stroke="#14202f"
        className="[stroke-width:3] group-hover:[stroke-width:5] group-focus-visible:fill-[#ff8a4c] group-focus-visible:[stroke-width:5]"
      />
    </g>
  );
}
