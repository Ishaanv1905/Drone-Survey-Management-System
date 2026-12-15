import { useState } from "react";
import { niceTicks } from "./ticks";

// Columns over time. `data` is [{ label, value, detail }]. Hovering or focusing
// a column shows its value, and the table below the chart lists all of them.
export function ColumnChart({ data, format, labelHeading, valueHeading }) {
  const [active, setActive] = useState(null);
  const ticks = niceTicks(Math.max(...data.map(({ value }) => value)));
  const top = ticks.at(-1);
  const percent = (value) => `${(value / top) * 100}%`;

  return (
    <div className="p-4">
      <div className="flex gap-3" onKeyDown={(e) => e.key === "Escape" && setActive(null)}>
        <div className="relative h-48 w-14 shrink-0 text-right text-xs text-muted" aria-hidden>
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 translate-y-1/2 whitespace-nowrap tabular-nums"
              style={{ bottom: percent(tick) }}
            >
              {tick === 0 ? "0" : format(tick)}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative h-48">
            {ticks.map((tick) => (
              <div
                key={tick}
                className="absolute inset-x-0 border-t border-line"
                style={{ bottom: percent(tick) }}
              />
            ))}
            <ul className="absolute inset-0 flex">
              {data.map(({ label, value, detail }, index) => (
                <li
                  key={label}
                  // Focusable, so that the values can be read with the keyboard.
                  tabIndex={0}
                  aria-label={`${label}: ${format(value)}, ${detail}`}
                  className="relative flex flex-1 items-end justify-center rounded-sm"
                  onPointerEnter={() => setActive(index)}
                  onPointerLeave={() => setActive(null)}
                  onFocus={() => setActive(index)}
                  onBlur={() => setActive(null)}
                >
                  <div
                    className={`w-full max-w-6 rounded-t bg-chart transition-opacity ${active === null || active === index ? "" : "opacity-50"}`}
                    style={{ height: percent(value) }}
                  />
                  {active === index && (
                    <div
                      className="absolute z-10 mb-1 rounded-md bg-night px-2.5 py-1.5 text-center text-xs whitespace-nowrap text-white shadow-lg"
                      style={{ bottom: `min(${percent(value)}, 75%)` }}
                      aria-hidden
                    >
                      <strong className="block text-sm">{format(value)}</strong>
                      {label} · {detail}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-2 flex text-center text-xs text-muted" aria-hidden>
            {data.map(({ label }) => (
              <span key={label} className="flex-1">
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <details className="mt-4 text-sm">
        <summary className="text-muted hover:text-ink">Show as a table</summary>
        <table className="mt-2 w-full">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="py-1.5 font-medium">{labelHeading}</th>
              <th className="py-1.5 text-right font-medium">{valueHeading}</th>
              <th className="py-1.5 text-right font-medium">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {data.map(({ label, value, detail }) => (
              <tr key={label}>
                <td className="py-1.5">{label}</td>
                <td className="py-1.5 text-right">{format(value)}</td>
                <td className="py-1.5 text-right text-muted">{detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
