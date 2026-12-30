import { describe, expect, it } from "vitest";
import { arrangeFrame, fitEvenSize, isCameraOnly, measureOverflow, rotateSize } from "./geometry.js";

const macScreen = { width: 3024, height: 1964 };
const iPad = { width: 1440, height: 1080 };

describe("isCameraOnly", () => {
  it("keeps Instagram on the person while YouTube shows the screen", () => {
    expect(isCameraOnly("present", "v", "me")).toBe(true);
    expect(isCameraOnly("present", "h", "me")).toBe(false);
  });

  it("shows the screen on Instagram when the person chose the stacked layout", () => {
    expect(isCameraOnly("present", "v", "stack")).toBe(false);
    expect(isCameraOnly("cam", "v", "stack")).toBe(true);
  });
});

describe("arrangeFrame", () => {
  it("fills the YouTube frame with the screen in the corner layouts", () => {
    const { screen, person, overlay } = arrangeFrame("h", "corner", macScreen);
    expect(overlay).toBe(true);
    expect(screen).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
    expect(person.x + person.width).toBeLessThan(1920);
    expect(person.y + person.height).toBeLessThan(1080);
  });

  it.each([macScreen, iPad, null])("never covers the screen side by side (%o)", (size) => {
    const { screen, person, overlay } = arrangeFrame("h", "side", size);
    expect(overlay).toBe(false);
    expect(person.x).toBeGreaterThanOrEqual(screen.x + screen.width);
    expect(person.x + person.width).toBe(1890);
    expect(person.height).toBe(screen.height);
    expect(screen.y + screen.height).toBeLessThanOrEqual(1080);
  });

  it("stacks the person below the screen on Instagram down to the bottom edge", () => {
    const { screen, person } = arrangeFrame("v", "corner", macScreen);
    expect(person.y).toBe(screen.y + screen.height);
    expect(person.y + person.height).toBe(1920);
  });
});

describe("picture sizes", () => {
  it("swaps the sides of a picture turned by a quarter", () => {
    expect(rotateSize(macScreen, 1)).toEqual({ width: 1964, height: 3024 });
    expect(rotateSize(macScreen, 2)).toEqual(macScreen);
  });

  it("allows dragging only along the side that spills out", () => {
    const overflow = measureOverflow({ width: 1920, height: 1080 }, { width: 1080, height: 1920 });
    expect(overflow.x).toBeGreaterThan(1);
    expect(overflow.y).toBeCloseTo(0);
  });

  it("shrinks a screen to even numbers within the limit and never enlarges it", () => {
    const size = fitEvenSize(macScreen, { width: 2560, height: 1600 });
    expect((size.width % 2) + (size.height % 2)).toBe(0);
    expect(size.height).toBeLessThanOrEqual(1600);
    expect(fitEvenSize({ width: 800, height: 600 }, { width: 2560, height: 1600 })).toEqual({
      width: 800,
      height: 600,
    });
  });
});
