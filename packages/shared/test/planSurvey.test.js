import { describe, expect, it } from "vitest";
import { createProjection, distanceBetween, planSurvey, SurveyError } from "../src/index.js";
import { groundSampleCm, photoFootprint, photoSpacing } from "../src/survey/camera.js";

const origin = { latitude: 12.97, longitude: 77.59 };
const projection = createProjection(origin);
const area = (...pairs) => pairs.map(([x, y]) => projection.toPosition({ x, y }));

const field = area([0, 0], [600, 0], [600, 300], [0, 300]);
const settings = { boundary: field, areaType: "GRID", altitude: 60, overlapPercent: 70 };
const plan = (change) => planSurvey({ ...settings, ...change });

describe("camera", () => {
  it("covers more ground, in less detail, from higher up", () => {
    expect(photoFootprint(60).width).toBeCloseTo(90);
    expect(photoFootprint(60).length).toBeCloseTo(60);
    expect(groundSampleCm(60)).toBeCloseTo(1.645, 3);
    expect(groundSampleCm(120)).toBeCloseTo(2 * groundSampleCm(60));
  });

  it("moves photos closer together as the overlap grows", () => {
    expect(photoSpacing(60, 0).betweenLanes).toBeCloseTo(90);
    expect(photoSpacing(60, 70).betweenLanes).toBeCloseTo(27);
    expect(photoSpacing(60, 70).alongLane).toBeCloseTo(18);
  });
});

describe("planSurvey", () => {
  it("flies a field back and forth along its long side", () => {
    const { waypoints, stats } = plan();

    // 300 m wide, 90 m per photo, lanes at most 27 m apart.
    expect(stats.laneCount).toBe(9);
    expect(waypoints).toHaveLength(18);
    expect(waypoints.map(({ sequence }) => sequence)).toEqual(waypoints.map((_, i) => i + 1));
    expect(distanceBetween(waypoints[0], waypoints[1])).toBeCloseTo(600, 0);
    expect(stats.area).toBeCloseTo(180_000, -1);
    expect(stats.distanceMeters).toBeCloseTo(9 * 600 + 210, 0);
    expect(stats.photoCount).toBe(9 * 34);
  });

  it("gives the length of the route it returns", () => {
    for (const areaType of ["GRID", "CROSSHATCH", "PERIMETER"]) {
      const { waypoints, stats } = plan({ areaType });
      const length = waypoints
        .slice(1)
        .reduce((sum, waypoint, i) => sum + distanceBetween(waypoints[i], waypoint), 0);
      expect(stats.distanceMeters).toBeCloseTo(length, 0);
    }
  });

  it.each([
    ["a field", field],
    ["a triangle", area([0, 0], [500, 80], [150, 420])],
    ["an L-shape", area([0, 0], [400, 0], [400, 150], [150, 150], [150, 400], [0, 400])],
    ["a slanted strip", area([0, 0], [700, 500], [650, 570], [-50, 70])],
    ["an area smaller than one photo", area([0, 0], [30, 0], [30, 20], [0, 20])],
  ])("covers all of %s, at any overlap", (_case, boundary) => {
    for (const areaType of ["GRID", "CROSSHATCH"]) {
      for (const overlapPercent of [0, 40, 85]) {
        const { stats } = plan({ boundary, areaType, overlapPercent });
        expect(stats.coveragePercent).toBe(100);
        expect(stats.areaCovered).toBeCloseTo(stats.area);
      }
    }
  });

  it("needs fewer lanes from higher up and more with a larger overlap", () => {
    const lanes = (change) => plan(change).stats.laneCount;
    expect(lanes({ altitude: 100 })).toBeLessThan(lanes());
    expect(lanes({ overlapPercent: 85 })).toBeGreaterThan(lanes());
  });

  it("adds a second pass at a right angle for a crosshatch", () => {
    const grid = plan();
    const crosshatch = plan({ areaType: "CROSSHATCH" });
    expect(crosshatch.waypoints.slice(0, 18)).toEqual(grid.waypoints);
    expect(crosshatch.stats.laneCount).toBe(9 + 20);

    // The second pass starts at the corner nearest to where the first one ends.
    const [end, start] = crosshatch.waypoints.slice(17, 19);
    expect(distanceBetween(end, start)).toBeLessThan(70);
  });

  it("flies one lap along the outline for a perimeter", () => {
    const { waypoints, stats } = plan({ areaType: "PERIMETER" });
    expect(waypoints).toHaveLength(5);
    expect(distanceBetween(waypoints[0], waypoints.at(-1))).toBeLessThan(0.1);
    expect(stats.distanceMeters).toBeCloseTo(1800, 0);
    // A band of 45 m inside the edge: all but the middle 510 x 210 m.
    expect(stats.coveragePercent).toBeCloseTo(100 * (1 - (510 * 210) / 180_000), -1);
  });

  it.each([
    ["crosses itself", area([0, 0], [300, 300], [300, 0], [0, 300]), /crosses itself/],
    ["is tiny", area([0, 0], [5, 0], [5, 5]), /too small/],
    ["is huge", area([0, 0], [3000, 0], [3000, 3000], [0, 3000]), /too large/],
  ])("refuses an area that %s", (_case, boundary, message) => {
    expect(() => plan({ boundary })).toThrow(SurveyError);
    expect(() => plan({ boundary })).toThrow(message);
  });

  it("refuses a plan with too many lanes", () => {
    const boundary = area([0, 0], [1900, 0], [1900, 1900], [0, 1900]);
    expect(() => plan({ boundary, altitude: 10, overlapPercent: 90 })).toThrow(/too many lanes/);
  });

  it("stays quick on the largest plans, because the preview runs it on every drag", () => {
    const boundary = area([0, 0], [1900, 0], [1900, 1900], [0, 1900]);
    const start = performance.now();
    plan({ boundary, areaType: "CROSSHATCH", altitude: 60, overlapPercent: 85 });
    expect(performance.now() - start).toBeLessThan(500);
  });
});
