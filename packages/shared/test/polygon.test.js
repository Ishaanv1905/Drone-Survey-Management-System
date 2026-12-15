import { describe, expect, it } from "vitest";
import {
  bestLaneAngle,
  containsPoint,
  convexHull,
  extentBetween,
  isSimplePolygon,
  polygonArea,
} from "../src/survey/polygon.js";

const points = (...pairs) => pairs.map(([x, y]) => ({ x, y }));
const rectangle = points([0, 0], [200, 0], [200, 50], [0, 50]);
const lShape = points([0, 0], [100, 0], [100, 40], [40, 40], [40, 100], [0, 100]);

describe("polygonArea", () => {
  it("is the same in both directions around the outline", () => {
    expect(polygonArea(rectangle)).toBe(10_000);
    expect(polygonArea(rectangle.toReversed())).toBe(10_000);
    expect(polygonArea(lShape)).toBe(6_400);
  });
});

describe("containsPoint", () => {
  it("knows the notch of an L-shape is outside", () => {
    expect(containsPoint(lShape, { x: 20, y: 80 })).toBe(true);
    expect(containsPoint(lShape, { x: 80, y: 80 })).toBe(false);
    expect(containsPoint(lShape, { x: -5, y: 20 })).toBe(false);
  });
});

describe("isSimplePolygon", () => {
  it.each([
    ["a rectangle", rectangle, true],
    ["an L-shape", lShape, true],
    ["a corner in the middle of a straight edge", points([0, 0], [5, 0], [10, 0], [5, 9]), true],
    ["a figure of eight", points([0, 0], [10, 10], [10, 0], [0, 10]), false],
    ["a repeated corner", points([0, 0], [10, 0], [10, 0], [5, 9]), false],
    ["an edge that doubles back", points([0, 0], [10, 0], [4, 0], [4, 9]), false],
    ["a corner that touches another edge", points([0, 0], [10, 0], [10, 9], [5, 0], [0, 9]), false],
    ["all corners on one line", points([0, 0], [5, 5], [10, 10]), false],
  ])("%s", (_case, corners, expected) => {
    expect(isSimplePolygon(corners)).toBe(expected);
  });
});

describe("convexHull", () => {
  it("drops the inner corner of an L-shape", () => {
    expect(convexHull(lShape)).toHaveLength(5);
    expect(convexHull(lShape)).not.toContainEqual({ x: 40, y: 40 });
  });
});

describe("bestLaneAngle", () => {
  it.each([0, 30, 75, 120])("follows the long side of a rectangle turned by %i°", (degrees) => {
    const radians = (degrees * Math.PI) / 180;
    const turned = rectangle.map(({ x, y }) => ({
      x: x * Math.cos(radians) - y * Math.sin(radians),
      y: x * Math.sin(radians) + y * Math.cos(radians),
    }));
    // Opposite directions are the same lane, so compare the angle modulo 180°.
    const difference = bestLaneAngle(turned) - radians;
    expect(Math.abs(Math.sin(difference))).toBeLessThan(1e-6);
  });
});

describe("extentBetween", () => {
  it("includes corners that lie between the two heights", () => {
    const triangle = points([0, 0], [100, 50], [0, 100]);
    expect(extentBetween(triangle, 40, 60)).toEqual({ start: 0, end: 100 });
    expect(extentBetween(triangle, 0, 10)).toEqual({ start: 0, end: 20 });
  });
});
