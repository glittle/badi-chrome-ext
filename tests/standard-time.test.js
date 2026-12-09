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

const names = Array.from({ length: 32 }, (_, i) => `n${i}`);
context._holyDaysEngine = context.HolyDays();
context.use24HourClock = false;
context.common.numberFormatter = { format: (n) => String(n) };
context.common.useArNames = false;
context.common.locationKnown = true;
context.bMonthNameAr = names;
context.bMonthMeaning = names;
context.bWeekdayNameAr = names;
context.bWeekdayMeaning = names;
context.bYearInVahidNameAr = names;
context.bYearInVahidMeaning = names;
context.gMonthLong = names;
context.gMonthShort = "Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec".split(",");
context.gWeekdayLong = names;
context.gWeekdayShort = "Sun,Mon,Tue,Wed,Thu,Fri,Sat".split(",");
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
  specialtime_1500s: "3 pm (Standard Time)",
};
context._cachedMessages = {};

function place(lat, lng) {
  context.common.locationLat = lat;
  context.common.locationLong = lng;
  context.common.locationKnown = true;
  context._knownDateInfos = {};
  context.assignLocationTimeZone();
}

function ridvanStart(bYear) {
  const info = context._holyDaysEngine.prepareDateInfos(bYear).find((day) => day.NameEn === "HolyDay_Ridvan1");
  const di = context.getDateInfo(info.GDate);
  const instant = context.eventStartInstant(di.frag1, info.Time, di.frag1SunTimes.sunset);
  return {
    clock: context.getTimeDisplay(instant),
    note: context.specialTimeNoteKey(info.Time, di.frag1),
    zone: context.locationTimeZone(),
  };
}

describe("standard-time holy days", () => {
  it("keeps Toronto on daylight time for the First Day of Riḍván", () => {
    place(43.65, -79.38);
    expect(context.locationTimeZone()).toBe("America/Toronto");
    // 184 BE is April 2027, while Eastern Time still changes clocks.
    const row = ridvanStart(184);
    expect(row.clock).toBe("4:00 pm");
    expect(row.note).toBe("specialTime_1500S");
    expect(context.getMessage(row.note)).toBe("3 pm (Standard Time)");
  });

  it("shows Regina the plain local time", () => {
    place(50.45, -104.61);
    expect(context.locationTimeZone()).toBe("America/Regina");
    const row = ridvanStart(184);
    expect(row.clock).toBe("3:00 pm");
    expect(row.note).toBe("");
  });

  it("shows Alberta the plain local time after clock changes ended", () => {
    place(51.05, -114.07);
    expect(context.locationTimeZone()).toBe("America/Edmonton");
    // 184 BE Riḍván is 21 April 2027. Alberta Time is year-round by then.
    const row = ridvanStart(184);
    expect(row.clock).toBe("3:00 pm");
    expect(row.note).toBe("");
  });

  it("still shifts Riḍván 2026 in Alberta, when Mountain Daylight Time was in effect", () => {
    place(51.05, -114.07);
    const row = ridvanStart(183);
    expect(row.clock).toBe("4:00 pm");
    expect(row.note).toBe("specialTime_1500S");
  });

  it("ignores a stale summer offset once Alberta and BC stopped changing clocks", () => {
    const staleStandard = -420;
    const staleDaylight = -360;
    const april2026 = new Date(2026, 3, 21, 15, 0, 0);
    const april2027 = new Date(2027, 3, 21, 15, 0, 0);
    const { daylightTimeInEffect } = context;

    expect(daylightTimeInEffect(april2026, "America/Edmonton", staleStandard, staleDaylight)).toBe(true);
    expect(daylightTimeInEffect(april2027, "America/Edmonton", staleStandard, staleDaylight)).toBe(false);
    expect(daylightTimeInEffect(april2027, "America/Vancouver", staleStandard, staleDaylight)).toBe(false);
    expect(daylightTimeInEffect(april2027, "America/Toronto", -300, -240)).toBe(true);
    expect(daylightTimeInEffect(april2027, "America/Regina", -360, -360)).toBe(false);
  });
});
