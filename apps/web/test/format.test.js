import { describe, expect, it } from "vitest";
import { formatArea, formatDistance, formatDuration, humanize } from "../src/lib/format";

describe("formatting", () => {
  it.each([
    [formatDistance, 850, "850 m"],
    [formatDistance, 2345, "2.35 km"],
    [formatArea, 900, "900 m²"],
    [formatArea, 125_000, "12.5 ha"],
    [formatDuration, 42, "42 s"],
    [formatDuration, 125.4, "2 min 5 s"],
    [formatDuration, 3720, "1 h 2 min"],
    [humanize, "IN_PROGRESS", "In progress"],
  ])("%o turns %o into %o", (format, value, text) => {
    expect(format(value)).toBe(text);
  });

  it("shows a dash when there is no value", () => {
    for (const format of [formatDistance, formatArea, formatDuration]) {
      expect(format(null)).toBe("–");
    }
  });
});
