import { memo } from "react";
import { LAND } from "./useDemoFlight";

// The outer fields go on past the edges of the land, to fill very wide screens.
const PARCELS = [
  { points: "-1600,0 466,0 498,250 -1600,444", fill: "#8aa84f", rows: 12 },
  { points: "-1600,461 500,268 540,600 -1600,600", fill: "#d8b365", rows: 96 },
  { points: "488,0 1010,0 1004,600 562,600", fill: "#6f9648" },
  { points: "1040,0 1330,0 1318,236 1036,214", fill: "#dcc779", rows: 4 },
  { points: "1036,232 1317,254 1300,600 1028,600", fill: "#7fa14b", rows: 88 },
  { points: "1350,0 3200,0 3200,600 1318,600", fill: "#a5b65c", rows: 28 },
];

const TREES = [
  [588, 560, 13],
  [612, 578, 10],
  [400, 330, 14],
  [428, 344, 10],
  [960, 40, 14],
  [984, 66, 11],
  [962, 92, 9],
  [1282, 300, 12],
  [1270, 326, 9],
  [420, 40, 13],
  [396, 62, 10],
  [1380, 560, 15],
  [1412, 574, 11],
  [60, 250, 12],
];

// An invented piece of farmland seen from above. Purely decorative, and it
// never changes, so it is drawn only once.
export const Landscape = memo(function Landscape() {
  return (
    <g aria-hidden>
      <defs>
        {PARCELS.filter(({ rows }) => rows !== undefined).map(({ rows }) => (
          <pattern
            key={rows}
            id={`rows-${rows}`}
            width="11"
            height="11"
            patternUnits="userSpaceOnUse"
            patternTransform={`rotate(${rows})`}
          >
            <path d="M0 2.5H11" stroke="#22330f" strokeOpacity="0.13" strokeWidth="3" />
          </pattern>
        ))}
      </defs>

      {/* Tracks between the fields show through the gaps. */}
      <rect x={-LAND.width} width={LAND.width * 3} height={LAND.height} fill="#e8dfc6" />
      {PARCELS.map(({ points, fill, rows }) => (
        <g key={points}>
          <polygon points={points} fill={fill} />
          {rows !== undefined && <polygon points={points} fill={`url(#rows-${rows})`} />}
        </g>
      ))}

      {/* A pond */}
      <path
        d="M1112 420c34-30 104-34 132 2 22 30 2 78-40 92-46 14-92 2-108-30-10-22-4-46 16-64z"
        fill="#c9c08d"
      />
      <path
        d="M1120 428c30-25 92-29 116 2 19 26 2 66-35 78-40 12-80 1-94-26-8-19-3-38 13-54z"
        fill="#4f97ad"
      />

      {/* A farmhouse and barn, lit from the top left */}
      <g transform="translate(196 108) rotate(-8)">
        <path d="M14 46h88v12H14zM88 8h14v50H88z" fill="#22330f" opacity="0.25" />
        <rect width="88" height="46" fill="#b4553a" />
        <path d="M0 23h88v23H0z" fill="#96432c" />
        <rect x="112" y="14" width="36" height="60" fill="#e6e2d6" />
        <path d="M130 14h18v60h-18z" fill="#cbc5b3" />
      </g>

      {TREES.map(([x, y, r]) => (
        <g key={`${x},${y}`}>
          <circle cx={x + r * 0.45} cy={y + r * 0.5} r={r} fill="#22330f" opacity="0.25" />
          <circle cx={x} cy={y} r={r} fill="#3d6b35" />
          <circle cx={x - r * 0.25} cy={y - r * 0.3} r={r * 0.6} fill="#54864a" />
        </g>
      ))}
    </g>
  );
});
