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
  specialtime_0100s: "1 am (Standard Time)",
  specialtime_0300s: "3 am (Standard Time)",
  specialtime_1200s: "Noon (Standard Time)",
  specialtime_1500s: "3 pm (Standard Time)",
  specialtime_ss2: "About 2 hours after sunset",
  eventtime: "{eventTime}",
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
  return holyDayView(info, di, instant);
}

const watched = {
  HolyDay_Ridvan1: "Riḍván",
  HolyDay_AscBaha: "Ascension of Bahá’u’lláh",
  HolyDay_Martyrdom: "Martyrdom of the Báb",
  HolyDay_AscAbdul: "Ascension of ‘Abdu’l-Bahá",
  HolyDay_DeclBab: "Declaration of the Báb",
};

function holyDayView(info, di, instant) {
  const noteKey = context.specialTimeNoteKey(info.Time, di.frag1, instant);
  const note = noteKey ? context.getMessage(noteKey) : "";
  const clock12 = context.getTimeDisplay(instant, 0);
  const clock24 = context.getTimeDisplay(instant, 24);
  return {
    name: info.NameEn,
    clock12,
    clock24,
    note,
    cell12: context.eventTimeCell(clock12, note),
    cell24: context.eventTimeCell(clock24, note),
    zone: context.locationTimeZone(),
  };
}

function watchedRows(bYear) {
  return context._holyDaysEngine
    .prepareDateInfos(bYear)
    .filter((info) => watched[info.NameEn])
    .map((info) => {
      const di = context.getDateInfo(info.GDate);
      const instant = context.eventStartInstant(di.frag1, info.Time, di.frag1SunTimes.sunset);
      return holyDayView(info, di, instant);
    });
}

describe("standard-time holy days", () => {
  it("keeps Toronto on daylight time for the First Day of Riḍván", () => {
    place(43.65, -79.38);
    expect(context.locationTimeZone()).toBe("America/Toronto");
    // 184 BE is April 2027, while Eastern Time still changes clocks.
    const row = ridvanStart(184);
    expect(row.clock12).toBe("4:00 pm");
    expect(row.clock24).toBe("16:00");
    expect(row.note).toBe("3 pm (Standard Time)");
    expect(row.cell12).toContain("3 pm (Standard Time)");
    expect(row.cell24).toContain("16:00");
    expect(row.cell24).toContain("3 pm (Standard Time)");
  });

  it("shows Regina the plain local time", () => {
    place(50.45, -104.61);
    expect(context.locationTimeZone()).toBe("America/Regina");
    const row = ridvanStart(184);
    expect(row.clock12).toBe("3:00 pm");
    expect(row.clock24).toBe("15:00");
    expect(row.note).toBe("");
    expect(row.cell12).toBe("3:00 pm");
    expect(row.cell24).toBe("15:00");
  });

  it("shows Alberta the plain local time after clock changes ended", () => {
    place(51.05, -114.07);
    expect(context.locationTimeZone()).toBe("America/Edmonton");
    // 184 BE Riḍván is 21 April 2027. Alberta Time is year-round by then.
    const row = ridvanStart(184);
    expect(row.clock12).toBe("3:00 pm");
    expect(row.note).toBe("");
    expect(row.cell12).toBe("3:00 pm");
  });

  it("still shifts Riḍván 2026 in Alberta, when Mountain Daylight Time was in effect", () => {
    place(51.05, -114.07);
    const row = ridvanStart(183);
    expect(row.clock12).toBe("4:00 pm");
    expect(row.note).toBe("3 pm (Standard Time)");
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

describe("defined time is hidden when it matches the observed clock", () => {
  function byName(rows) {
    return Object.fromEntries(rows.map((row) => [row.name, row]));
  }

  it("hides matching clocks in Calgary for 184 BE, in 12-hour and 24-hour cells", () => {
    place(51.05, -114.07);
    const rows = byName(watchedRows(184));
    expect(rows.HolyDay_Ridvan1.clock12).toBe("3:00 pm");
    expect(rows.HolyDay_Ridvan1.clock24).toBe("15:00");
    expect(rows.HolyDay_Ridvan1.cell12).toBe("3:00 pm");
    expect(rows.HolyDay_Ridvan1.cell24).toBe("15:00");

    expect(rows.HolyDay_AscBaha.clock12).toBe("3:00 am");
    expect(rows.HolyDay_AscBaha.cell24).toBe("3:00");

    expect(rows.HolyDay_Martyrdom.clock12).toBe("noon");
    expect(rows.HolyDay_Martyrdom.clock24).toBe("12:00");
    expect(rows.HolyDay_Martyrdom.cell12).toBe("noon");
    expect(rows.HolyDay_Martyrdom.cell24).toBe("12:00");

    expect(rows.HolyDay_AscAbdul.clock12).toBe("1:00 am");
    expect(rows.HolyDay_AscAbdul.cell24).toBe("1:00");

    // Sunset-relative: the observed clock is not the defined phrase.
    expect(rows.HolyDay_DeclBab.note).toBe("About 2 hours after sunset");
    expect(rows.HolyDay_DeclBab.cell12).toContain("About 2 hours after sunset");
    expect(rows.HolyDay_DeclBab.cell24).toContain("About 2 hours after sunset");
    expect(rows.HolyDay_DeclBab.clock12).not.toBe(rows.HolyDay_DeclBab.note);
  });

  it("keeps the defined time in Toronto only where daylight time moves the clock", () => {
    place(43.65, -79.38);
    const rows = byName(watchedRows(184));

    expect(rows.HolyDay_Ridvan1.clock12).toBe("4:00 pm");
    expect(rows.HolyDay_Ridvan1.clock24).toBe("16:00");
    expect(rows.HolyDay_Ridvan1.note).toBe("3 pm (Standard Time)");

    expect(rows.HolyDay_AscBaha.clock12).toBe("4:00 am");
    expect(rows.HolyDay_AscBaha.clock24).toBe("4:00");
    expect(rows.HolyDay_AscBaha.note).toBe("3 am (Standard Time)");

    expect(rows.HolyDay_Martyrdom.clock12).toBe("1:00 pm");
    expect(rows.HolyDay_Martyrdom.clock24).toBe("13:00");
    expect(rows.HolyDay_Martyrdom.note).toBe("Noon (Standard Time)");

    // Late November is Eastern Standard Time, so 1:00 am matches the rule.
    expect(rows.HolyDay_AscAbdul.clock12).toBe("1:00 am");
    expect(rows.HolyDay_AscAbdul.clock24).toBe("1:00");
    expect(rows.HolyDay_AscAbdul.note).toBe("");
    expect(rows.HolyDay_AscAbdul.cell12).toBe("1:00 am");

    expect(rows.HolyDay_DeclBab.note).toBe("About 2 hours after sunset");
    expect(rows.HolyDay_DeclBab.cell12).toContain('<div class="forHD time">');
    expect(rows.HolyDay_DeclBab.cell24).toContain("About 2 hours after sunset");
  });
});
