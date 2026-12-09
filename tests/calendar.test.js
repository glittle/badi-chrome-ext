import { describe, expect, it } from "vitest";
import { loadExtensionScripts } from "./load-scripts.js";

const context = loadExtensionScripts(
  ["public/third-party/tz-lookup.js", "public/location-time.js", "public/suncalc.js", "public/holyDays.js"],
  { common: { locationLat: 32.82, locationLong: 34.99, locationKnown: true } },
);
const engine = context.HolyDays();

describe("Badíʿ dates", () => {
  it("puts Naw-Rúz 183 at noon on 21 March 2026", () => {
    const nawRuz = engine.getNawRuz(2026, true);
    expect(nawRuz.getFullYear()).toBe(2026);
    expect(nawRuz.getMonth()).toBe(2);
    expect(nawRuz.getDate()).toBe(21);

    const badi = engine.getBDate(new Date(2026, 2, 21, 12, 0, 0));
    expect(badi).toMatchObject({ y: 183, m: 1, d: 1, eve: false });
  });

  it("maps noon on 6 December 2026 to 14 Qawl 183", () => {
    // Qawl is month 14. This is the daylight date shown in the popup.
    const badi = engine.getBDate(new Date(2026, 11, 6, 12, 0, 0));
    expect(badi).toMatchObject({ y: 183, m: 14, d: 14, eve: false });
  });

  it("starts the next Badíʿ day after sunset", () => {
    const daylight = engine.getBDate(new Date(2026, 11, 6, 12, 0, 0));
    const evening = engine.getBDate(new Date(2026, 11, 6, 22, 0, 0));
    expect(daylight.eve).toBe(false);
    expect(evening.eve).toBe(true);
    expect(evening.d).toBe(daylight.d + 1);
    expect(evening.m).toBe(daylight.m);
    expect(evening.y).toBe(daylight.y);
  });
});
