import fs from "node:fs";
import vm from "node:vm";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

function loadWheelMath() {
  const context = vm.createContext({ console, Math, Date, String });
  const code = fs.readFileSync("public/calWheel.js", "utf8");
  vm.runInContext(`${code}\nthis.wheelClockMath = wheelClockMath;`, context, { filename: "public/calWheel.js" });
  return context.wheelClockMath;
}

describe("wheel clock math", () => {
  const math = loadWheelMath();

  it("uses the petal hub as the shared centre", () => {
    expect(math.hubX).toBe(339);
    expect(math.hubY).toBe(335);
    const css = fs.readFileSync("styles/calWheel.less", "utf8");
    const js = fs.readFileSync("public/calWheel.js", "utf8");
    expect(css).toMatch(/transform-origin:\s*@wheelHubX\s+@wheelHubY/);
    expect(css).toMatch(/@wheelHubX:\s*339px/);
    expect(css).toMatch(/@wheelHubY:\s*335px/);
    expect(js).toMatch(/transformOrigin:\s*"39px 335px"/);
  });

  it("sweeps month and day hands from 10% to 90% of the slice", () => {
    expect(math.monthSweepFraction(1)).toBeCloseTo(0.1);
    expect(math.monthSweepFraction(19)).toBeCloseTo(0.9);
    expect(math.monthSweepFraction(10)).toBeCloseTo(0.5);
    expect(math.sweepFraction(0)).toBeCloseTo(0.1);
    expect(math.sweepFraction(1)).toBeCloseTo(0.9);
    expect(math.sweepFraction(0.5)).toBeCloseTo(0.5);

    const day1 = math.sweepDeg(15, math.monthSweepFraction(1), 150);
    const day19 = math.sweepDeg(15, math.monthSweepFraction(19), 150);
    const centre = math.sliceVisualDeg(15, 150);
    expect(day1).toBeLessThan(centre);
    expect(day19).toBeGreaterThan(centre);
    expect(day19 - day1).toBeCloseTo(math.sliceDeg * 0.8);
  });

  it("places pills on the petal midline, not the slice rotation ray", () => {
    expect(math.centerlineOffsetPx).toBeCloseTo(4.333333, 5);
    // Month numbers sit on the midline, about 2.21° clockwise of the rotation ray.
    expect(math.sliceVisualDeg(12, 112.19) - math.sliceCenterDeg(12)).toBeCloseTo(2.21, 1);
    // The same sideways shift is a smaller angle farther from the hub.
    expect(math.sliceVisualDeg(12, 279) - math.sliceCenterDeg(12)).toBeCloseTo(0.89, 1);
    expect(math.sliceVisualDeg(12, 150)).toBeGreaterThan(math.sliceCenterDeg(12));
  });

  it("places Year closer in than Unity only when they share a slice", () => {
    const apart = math.clockRadii(12, 10);
    expect(apart.yearR).toBe(apart.unityR);
    const same = math.clockRadii(4, 4);
    expect(same.yearR).toBeLessThan(same.unityR);
    expect(same.monthR).toBeLessThan(math.innerR);
    expect(same.dayR).toBeGreaterThan(math.innerR);
    // Month pill is half its height farther in than a tangent to the inner curve.
    expect(apart.monthR).toBe(math.innerR - 18);
    // Day pill sits inward of the month name. One pill-height from 150 still overlapped it.
    expect(apart.dayR).toBe(126);
  });

  it("aims the month hand at the 10% to 90% point halfway through the petal", () => {
    expect(math.sliceMidR).toBe((math.innerR + 317) / 2);
    const atPill = math.sweepDeg(15, math.monthSweepFraction(19), math.clockRadii(12, 10).monthR);
    const atMid = math.sweepDeg(15, math.monthSweepFraction(19), math.sliceMidR);
    expect(atMid).not.toBeCloseTo(atPill, 2);
    expect(math.monthHandW).toBeLessThan(8);
    expect(math.monthHandW).toBeLessThanOrEqual(3 * math.dayHandW);
    expect(math.handTipR(68, 18)).toBeGreaterThan(68 + 9);
  });

  it("rotates pills with the slice so they stay tangent to the centreline", () => {
    const js = fs.readFileSync("public/calWheel.js", "utf8");
    expect(js).toMatch(/tangentDeg:\s*wheelSliceCenterDeg/);
    expect(js).toMatch(/rotate\(\$\{tangent\}\)/);
    // The hub-to-pill angle is not the slice angle, so using it would tilt the pill.
    expect(math.sliceVisualDeg(15, 68)).not.toBeCloseTo(math.sliceCenterDeg(15), 1);
  });

  it("uses midday progress when the focused date is not today", () => {
    const di = {
      bYear: 183,
      bMonth: 15,
      bDay: 12,
      frag1SunTimes: { sunset: new Date("2026-12-21T00:00:00Z") },
      frag2SunTimes: { sunset: new Date("2026-12-22T00:00:00Z") },
    };
    const nowDi = { bYear: 183, bMonth: 15, bDay: 14 };
    expect(math.dayProgress(di, nowDi, Date.now())).toBe(0.5);
  });

  it("maps sunset-to-sunset progress on the current Badíʿ day", () => {
    const start = new Date("2026-12-23T16:00:00Z");
    const end = new Date("2026-12-24T16:00:00Z");
    const di = {
      bYear: 183,
      bMonth: 15,
      bDay: 14,
      frag1SunTimes: { sunset: start },
      frag2SunTimes: { sunset: end },
    };
    const mid = start.getTime() + (end.getTime() - start.getTime()) / 2;
    expect(math.dayProgress(di, di, mid)).toBeCloseTo(0.5);
    expect(math.dayProgress(di, di, start.getTime() - 1000)).toBe(0);
    expect(math.dayProgress(di, di, end.getTime() + 1000)).toBe(1);
  });
});

describe("wheel clock markup", () => {
  it("adds mutually exclusive Show pointer and Clock checkboxes", () => {
    const html = fs.readFileSync("entrypoints/popup.html", "utf8");
    const page = new JSDOM(html);
    const doc = page.window.document;
    expect(doc.querySelector("#cbShowPointer")).toBeTruthy();
    expect(doc.querySelector("#cbClockMode")).toBeTruthy();
    expect(doc.querySelector("#askShowPointer [data-msg='clockMode']")).toBeTruthy();
    expect(doc.querySelector("#clockYearCorner")).toBeTruthy();
    expect(doc.querySelector("#wheelClock")).toBeTruthy();
    expect(doc.querySelector("#wheelYearHolder #wheelYear")).toBeTruthy();

    const popup = fs.readFileSync("public/popup.js", "utf8");
    expect(popup).toContain('dom("#cbClockMode")');
    expect(popup).toContain("syncStorageKey.clockMode");
    expect(popup).toMatch(/cbClockMode[\s\S]*cbShowPointer"\)\.prop\("checked", false\)/);
  });
});
