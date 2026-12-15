import { describe, expect, it } from "vitest";
import {
  formatArea,
  formatDistance,
  formatDuration,
  formatWeek,
  humanize,
} from "../src/lib/format";

describe("formatting", () => {
  it.each([
    [formatDistance, 850, "850 m"],
    [formatDistance, 2345, "2.35 km"],
    [formatArea, 900, "900 m²"],
    [formatArea, 125_000, "12.5 ha"],
    [formatDuration, 42, "42 s"],
    [formatDuration, 125.4, "2 min 5 s"],
    [formatDuration, 2736, "46 min"],
    [formatDuration, 3599, "1 h 0 min"],
    [formatDuration, 3720, "1 h 2 min"],
    [humanize, "IN_PROGRESS", "In progress"],
  ])("%o turns %o into %o", (format, value, text) => {
    expect(format(value)).toBe(text);
  });

  it("names a week by its first day in UTC, wherever the user is", () => {
    expect(formatWeek("2026-01-05T00:00:00.000Z")).toMatch(/5/);
  });

  it("shows a dash when there is no value", () => {
    for (const format of [formatDistance, formatArea, formatDuration]) {
      expect(format(null)).toBe("–");
    }
  });
});
