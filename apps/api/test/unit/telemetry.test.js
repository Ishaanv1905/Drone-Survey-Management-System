import { createFlightProfile } from "@drone-survey/shared";
import { describe, expect, it } from "vitest";
import { samplesBetween } from "../../src/simulation/telemetry.js";

const at = (latitude) => ({ latitude, longitude: 77.59 });
const profile = createFlightProfile({
  home: at(12.97),
  waypoints: [at(12.971), at(12.973)],
  altitude: 60,
  overlapPercent: 70,
});
const flight = { profile, startBattery: 90 };
const seconds = (from, to) => samplesBetween(flight, from, to).map(({ second }) => second);

describe("samplesBetween", () => {
  it("records every two seconds, including the launch", () => {
    expect(seconds(-1, 0)).toEqual([0]);
    expect(seconds(0, 5)).toEqual([2, 4]);
    expect(seconds(5, 6)).toEqual([6]);
    expect(seconds(6, 6)).toEqual([]);
  });

  it("gives the same recording whatever the size of the steps", () => {
    const { durationSeconds } = profile;
    const inSteps = (size) => {
      const result = samplesBetween(flight, -1, 0);
      for (let t = 0; t < durationSeconds; t += size) {
        result.push(...samplesBetween(flight, t, Math.min(t + size, durationSeconds)));
      }
      return result;
    };
    expect(inSteps(0.7)).toEqual(inSteps(50));
  });

  it("ends with the landing, once", () => {
    const { durationSeconds } = profile;
    expect(samplesBetween(flight, 0, durationSeconds).at(-1)).toMatchObject({
      second: Math.ceil(durationSeconds),
      altitude: 0,
      speed: 0,
    });
    // The runner can take a few more ticks to finish the paperwork.
    expect(seconds(durationSeconds, durationSeconds)).toEqual([]);
  });
});
