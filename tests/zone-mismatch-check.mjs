// Child process. The parent sets TZ. Dates and sunset clocks must follow the
// saved place, not this process's zone.
import { loadExtensionScripts } from "./load-scripts.js";

const request = JSON.parse(process.argv[2]);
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
context.common.locationLat = request.lat;
context.common.locationLong = request.lng;
context.common.locationKnown = true;
context.common.numberFormatter = { format: (n) => String(n) };
context.common.useArNames = false;
context.assignLocationTimeZone();
context.bMonthNameAr = names;
context.bMonthMeaning = names;
context.bWeekdayNameAr = names;
context.bWeekdayMeaning = names;
context.bYearInVahidNameAr = names;
context.bYearInVahidMeaning = names;
context.gMonthLong = names;
context.gMonthShort = names;
context.gWeekdayLong = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
context.gWeekdayShort = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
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

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (context.locationTimeZone() !== request.tz) {
  fail(`expected ${request.tz}, got ${context.locationTimeZone()}`);
}

if (request.mode === "haifa") {
  const engine = context._holyDaysEngine;
  const nawRuz = engine.getBDate(new Date(2026, 2, 21, 12, 0, 0));
  if (nawRuz.y !== 183 || nawRuz.m !== 1 || nawRuz.d !== 1 || nawRuz.eve !== false) {
    fail(`Naw-Rúz noon: ${JSON.stringify(nawRuz)}`);
  }
  const daylight = engine.getBDate(new Date(2026, 11, 6, 12, 0, 0));
  if (daylight.y !== 183 || daylight.m !== 14 || daylight.d !== 14 || daylight.eve !== false) {
    fail(`6 Dec noon: ${JSON.stringify(daylight)}`);
  }
  const evening = engine.getBDate(new Date(2026, 11, 6, 22, 0, 0));
  if (!evening.eve || evening.d !== daylight.d + 1 || evening.m !== daylight.m || evening.y !== daylight.y) {
    fail(`6 Dec evening: ${JSON.stringify(evening)} after ${JSON.stringify(daylight)}`);
  }
  process.exit(0);
}

const rows = [];
for (const year of [180, 181, 182, 183]) {
  const infos = context._holyDaysEngine.prepareDateInfos(year);
  for (const info of infos) {
    if (!info.Type || (info.Type[0] !== "H" && info.Type !== "M")) {
      continue;
    }
    const di = context.getDateInfo(info.GDate);
    const sun = context.zonedParts(di.frag1SunTimes.sunset, request.tz);
    if (sun.hour < 15 || sun.hour > 22) {
      fail(`${info.NameEn} ${year} sunset hour ${sun.hour} in ${request.tz}`);
    }
    const text = di.startingSunsetDesc;
    if (!/pm/.test(text) || /\bam\b/.test(text)) {
      fail(`${info.NameEn} ${year} sunset text ${text}`);
    }
    rows.push({
      y: year,
      type: info.Type,
      name: info.NameEn,
      code: info.BDateCode,
      frag1: [di.frag1Year, di.frag1Month + 1, di.frag1Day, di.frag1Weekday],
      frag2: [di.frag2Year, di.frag2Month + 1, di.frag2Day, di.frag2Weekday],
      sunset: [sun.hour, sun.minute],
      sunsetText: text,
    });
  }
}

const bab = rows.find((row) => row.y === 181 && row.name === "HolyDay_DeclBab");
if (!bab) {
  fail("missing Declaration of the Báb 181");
}
const frag2 = bab.frag2.join("-");
const frag1 = bab.frag1.join("-");
if (frag2 !== "2024-5-23-4" || frag1 !== "2024-5-22-3") {
  fail(`Declaration of the Báb ${frag1} -> ${frag2}`);
}

console.log(JSON.stringify(rows));
