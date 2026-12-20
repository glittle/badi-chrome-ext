import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { loadExtensionScripts } from "./load-scripts.js";

const context = loadExtensionScripts(
  [
    "public/third-party/tz-lookup.js",
    "public/location-time.js",
    "public/third-party/dayjs.min.js",
    "public/suncalc.js",
    "public/holyDays.js",
    "public/shared.js",
  ],
  { browser: { storage: { local: {}, sync: {} } } },
);

context._holyDaysEngine = context.HolyDays();
context.use24HourClock = false;
context.common.numberFormatter = { format: (n) => String(n) };
context.common.useArNames = false;

const names = Array.from({ length: 32 }, (_, i) => `n${i}`);
context.bMonthNameAr = names;
context.bMonthMeaning = names;
context.bWeekdayNameAr = names;
context.bWeekdayMeaning = names;
context.bYearInVahidNameAr = names;
context.bYearInVahidMeaning = names;
context.gMonthLong = names;
context.gMonthShort = names;
context.gWeekdayLong = names;
context.gWeekdayShort = names;
context.elements = ["Fire", "Air", "Water", "Earth"];
context.ordinal = {};
context.ordinalNames = {};
context._rawMessages = {
  timeformat12: "{time} {ampm}",
  am: "am",
  pm: "pm",
  noon: "noon",
  midnight: "midnight",
  eralong: "BE",
  eraabbrev: "BE",
  erashort: "BE",
  vahid: "Vahid",
  vahidlocal: "Vahid",
  kullishay: "Kull-i-Shay",
  kullishaylocal: "Kull-i-Shay",
  aftersunset: "after sunset",
  beforesunset: "before sunset",
  daystartedpast: "started",
  daystartedfuture: "starts",
  dayendedpast: "ended",
  dayendedfuture: "ends",
  gcombined_1: "{frag1MonthShort} {frag1Day}/{frag2Day}",
  gcombined_2: "{frag1MonthShort} {frag1Day}/{frag2MonthShort} {frag2Day}",
  gcombined_3: "{frag1MonthShort} {frag1Day}, {frag1Year}/{frag2MonthShort} {frag2Day}, {frag2Year}",
  gcombinedy_1: "{gCombined}, {frag2Year}",
  gcombinedy_2: "{gCombined}, {frag2Year}",
  gcombinedy_3: "{gCombined}",
  nearestsunseteve: "eve",
  nearestsunsetday: "day",
};
context._cachedMessages = {};

function partsInZone(date, timeZone) {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);
  const parts = Object.fromEntries(formatted.filter((p) => p.type !== "literal").map((p) => [p.type, p.value]));
  let hour = Number(parts.hour);
  if (hour === 24) hour = 0;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour,
    minute: Number(parts.minute),
  };
}

describe("sunset times", () => {
  it("does not format an unknown time as NaN", () => {
    expect(context.getTimeDisplay(new Date(NaN))).toBe("");
    expect(context.getTimeDisplay(null)).toBe("");
    expect(context.getTimeDisplay(new Date(NaN))).not.toMatch(/NaN/);

    context.common.locationKnown = true;
    context.common.locationLat = undefined;
    context.common.locationLong = undefined;
    context._knownDateInfos = {};
    const when = new Date(2022, 9, 9, 12, 0, 0);
    const early = context.getDateInfo(when);
    expect(early.startingSunsetDesc).toBe("");
    expect(early.endingSunsetDesc).toBe("");
    expect(JSON.stringify(early)).not.toMatch(/NaN/);

    context.common.locationLat = 35.68;
    context.common.locationLong = 139.69;
    const ready = context.getDateInfo(when);
    expect(ready.endingSunsetDesc).toMatch(/pm|am/);
    expect(ready.endingSunsetDesc).not.toMatch(/NaN/);
    const sunset = partsInZone(ready.frag2SunTimes.sunset, "Asia/Tokyo");
    expect(sunset.hour).toBeGreaterThanOrEqual(15);
    expect(sunset.hour).toBeLessThanOrEqual(20);
  });

  it("keeps sunset on the local afternoon in Tokyo, Calgary, and Honolulu", () => {
    // SunCalc reads the civil day from the process clock, which is the
    // browser's zone. Each city has to be checked with that zone in effect,
    // or local midnight is a different date and the assertion is meaningless.
    const places = [
      { lat: 35.68, lng: 139.69, tz: "Asia/Tokyo", days: [[2022, 10, 9], [2022, 10, 26]] },
      { lat: 51.05, lng: -114.07, tz: "America/Edmonton", days: [[2022, 10, 26]] },
      { lat: 21.31, lng: -157.86, tz: "Pacific/Honolulu", days: [[2022, 10, 26]] },
    ];
    for (const place of places) {
      const run = spawnSync(process.execPath, ["tests/sunset-local-afternoon.mjs", JSON.stringify(place)], {
        cwd: process.cwd(),
        env: { ...process.env, TZ: place.tz },
        encoding: "utf8",
      });
      expect(run.stderr || run.stdout, place.tz).toBe("");
      expect(run.status, run.stderr || run.stdout).toBe(0);
    }
  });
});

describe("month navigation", () => {
  it("stops on Ayyám-i-Há between Mulk and `Alá", () => {
    const { stepBadiMonth } = context;
    expect(stepBadiMonth(183, 18, 1)).toEqual({ year: 183, month: 0 });
    expect(stepBadiMonth(183, 0, 1)).toEqual({ year: 183, month: 19 });
    expect(stepBadiMonth(183, 19, 1)).toEqual({ year: 184, month: 1 });

    expect(stepBadiMonth(183, 19, -1)).toEqual({ year: 183, month: 0 });
    expect(stepBadiMonth(183, 0, -1)).toEqual({ year: 183, month: 18 });
    expect(stepBadiMonth(183, 1, -1)).toEqual({ year: 182, month: 19 });

    expect(stepBadiMonth(183, 18, -1)).toEqual({ year: 183, month: 17 });
    expect(stepBadiMonth(183, 5, 1)).toEqual({ year: 183, month: 6 });
    expect(stepBadiMonth(0, 18, 1)).toEqual({ year: 0, month: 18 });
    expect(stepBadiMonth(1001, 19, -1)).toEqual({ year: 1001, month: 19 });
  });
});
