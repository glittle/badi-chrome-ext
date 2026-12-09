import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

const SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const BADI = ["", "Jalal", "Jamal", "Kamal", "Fidal", "Idal", "Istijlal", "Istiqlal"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const EXPECTED_HEADERS = {
  6: [
    ["Sat", "Jalal"],
    ["Sun", "Jamal"],
    ["Mon", "Kamal"],
    ["Tue", "Fidal"],
    ["Wed", "Idal"],
    ["Thu", "Istijlal"],
    ["Fri", "Istiqlal"],
  ],
  0: [
    ["Sun", "Jamal"],
    ["Mon", "Kamal"],
    ["Tue", "Fidal"],
    ["Wed", "Idal"],
    ["Thu", "Istijlal"],
    ["Fri", "Istiqlal"],
    ["Sat", "Jalal"],
  ],
  1: [
    ["Mon", "Kamal"],
    ["Tue", "Fidal"],
    ["Wed", "Idal"],
    ["Thu", "Istijlal"],
    ["Fri", "Istiqlal"],
    ["Sat", "Jalal"],
    ["Sun", "Jamal"],
  ],
};

function boot() {
  const html = `<!DOCTYPE html><html><body>
    <div id="pageCalGreg">
      <div id="weekStartHolder" class="NoPrint"><label for="weekStart"></label><select id="weekStart"></select></div>
      <div class="calendar"></div>
    </div>
  </body></html>`;
  const page = new JSDOM(html, { url: "https://badi.test/popup.html", runScripts: "dangerously" });
  const { window } = page;
  const ctx = page.getInternalVMContext();
  const mem = { local: {}, sync: {} };
  const area = (store) => ({
    async get(key) {
      if (key === undefined || key === null || key === "") return { ...store };
      return { [key]: store[key] };
    },
    async set(obj) {
      Object.assign(store, obj);
    },
    async remove(key) {
      delete store[key];
    },
  });
  window.browser = { storage: { local: area(mem.local), sync: area(mem.sync) } };

  for (const name of [
    "public/dom.js",
    "public/third-party/dayjs.min.js",
    "public/suncalc.js",
    "public/holyDays.js",
    "public/shared.js",
    "public/calGreg.js",
  ]) {
    const filename = path.resolve(name);
    // Classic scripts share lexical const bindings. Node's vm does not, so
    // publish the calendar constructor the popup calls.
    let code = fs.readFileSync(filename, "utf8");
    if (name.endsWith("calGreg.js")) code += "\nglobalThis.CalGreg = CalGreg;\n";
    vm.runInContext(code, ctx, { filename });
  }

  window.use24HourClock = false;
  window._cachedMessages = {};
  window._rawMessages = {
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
    weekstartoption: "Week starts: ",
    weekstartsaturday: "Saturday",
    weekstartsunday: "Sunday",
    weekstartmonday: "Monday",
  };
  window._knownDateInfos = {};
  window.bMonthNameAr = Array.from({ length: 20 }, (_, i) => (i === 0 ? "Ayyam" : `M${i}`));
  window.bMonthMeaning = window.bMonthNameAr.slice();
  window.bWeekdayNameAr = BADI.slice();
  window.bWeekdayMeaning = ["", "Glory", "Beauty", "Perfection", "Grace", "Justice", "Majesty", "Independence"];
  window.bYearInVahidNameAr = Array.from({ length: 20 }, (_, i) => `Y${i}`);
  window.bYearInVahidMeaning = window.bYearInVahidNameAr.slice();
  window.gWeekdayLong = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  window.gWeekdayShort = SHORT.slice();
  window.gMonthLong = MONTHS.slice();
  window.gMonthShort = MONTHS.map((name) => name.slice(0, 3));
  window.elements = ["Fire", "Air", "Water", "Earth"];
  window.ordinal = {};
  window.ordinalNames = {};
  window.common.useArNames = true;
  window.common.numberFormatter = { format: (n) => String(n) };
  window.common.locationLat = 32.82;
  window.common.locationLong = 34.99;
  window.common.locationKnown = true;
  window.common.locationName = "Haifa";
  window.common.languageCode = "en";
  window.common.weekStart = "6";
  window.setupLanguageChoice();
  window._holyDaysEngine = window.HolyDays();
  const cal = window.CalGreg();
  return { window, cal };
}

function monthEl(window, month) {
  const el = window.document.getElementById(`m${month}`);
  if (!el) throw new Error(`missing month ${month}`);
  return el;
}

function headersOf(el) {
  return [...el.querySelectorAll(".colName")].map((col) => [
    col.querySelector("div").textContent,
    col.querySelector(".weekDay").textContent,
  ]);
}

function dayCells(el) {
  return [...el.querySelectorAll(".gd, .outside")];
}

function cellParts(el) {
  const match = el.id.match(/^([io])gd(\d+)_(\d+)$/);
  if (!match) throw new Error(`unexpected cell id ${el.id}`);
  return { outside: match[1] === "o", month: Number(match[2]), day: Number(match[3]) };
}

function cellToDate(year, focusMonth, el) {
  const { month, day } = cellParts(el);
  let cellYear = year;
  if (focusMonth === 0 && month === 11) cellYear -= 1;
  if (focusMonth === 11 && month === 0) cellYear += 1;
  return new Date(cellYear, month, day);
}

function gridBounds(year, month, startDow) {
  const start = new Date(year, month, 1);
  start.setDate(1 - ((start.getDay() - startDow + 7) % 7));
  const end = new Date(year, month + 1, 0);
  const endDow = (startDow + 6) % 7;
  end.setDate(end.getDate() + ((endDow - end.getDay() + 7) % 7));
  return { start, end };
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function ayyamDates(window, year) {
  const found = [];
  for (let month = 0; month <= 3; month++) {
    const days = new Date(year, month + 1, 0).getDate();
    for (let day = 1; day <= days; day++) {
      const when = new Date(year, month, day);
      const di = window.getDateInfo(when);
      if (di.bMonth === 0) found.push({ month, day, bDay: di.bDay });
    }
  }
  return found;
}

describe("week start setting", () => {
  it("keeps Saturday when the stored value is missing or not one of the three choices", () => {
    const { window } = boot();
    expect(window.normalizeWeekStart(undefined)).toBe("6");
    expect(window.normalizeWeekStart(null)).toBe("6");
    expect(window.normalizeWeekStart("")).toBe("6");
    expect(window.normalizeWeekStart("saturday")).toBe("6");
    expect(window.normalizeWeekStart("2")).toBe("6");
    expect(window.normalizeWeekStart("5")).toBe("6");
    expect(window.normalizeWeekStart("6")).toBe("6");
    expect(window.normalizeWeekStart(6)).toBe("6");
    expect(window.normalizeWeekStart("0")).toBe("0");
    expect(window.normalizeWeekStart(0)).toBe("0");
    expect(window.normalizeWeekStart("1")).toBe("1");
    expect(window.normalizeWeekStart(1)).toBe("1");
    expect(window.syncStorageKey.weekStart).toBe("weekStart");
  });

  it("saves the choice in sync storage and reads it back", async () => {
    const { window } = boot();
    expect(await window.getFromStorageSyncAsync(window.syncStorageKey.weekStart, "6")).toBe("6");
    await window.putInStorageSyncAsync(window.syncStorageKey.weekStart, "1");
    expect(await window.getFromStorageSyncAsync(window.syncStorageKey.weekStart, "6")).toBe("1");
    await window.putInStorageSyncAsync(window.syncStorageKey.weekStart, "0");
    expect(window.normalizeWeekStart(await window.getFromStorageSyncAsync(window.syncStorageKey.weekStart, "6"))).toBe("0");
  });
});

describe("Gregorian calendar week columns", () => {
  const { window, cal } = boot();
  const year = 2026;
  const sample = new Date(year, 0, 15, 12, 0, 0);

  function show(weekStart) {
    window.common.weekStart = weekStart;
    cal.showCalendar(window.getDateInfo(sample));
  }

  it.each([
    ["6", 6],
    ["0", 0],
    ["1", 1],
  ])("lays out %s from the chosen weekday, including month and year edges", (stored, startDow) => {
    show(stored);
    const ayyam = ayyamDates(window, year);
    expect(ayyam.length === 4 || ayyam.length === 5).toBe(true);

    for (let month = 0; month < 12; month++) {
      const el = monthEl(window, month);
      expect(headersOf(el)).toEqual(EXPECTED_HEADERS[startDow]);

      const cells = dayCells(el);
      expect(cells.length).toBeGreaterThan(0);
      expect(cells.length % 7).toBe(0);

      const { start, end } = gridBounds(year, month, startDow);
      expect(sameDay(cellToDate(year, month, cells[0]), start)).toBe(true);
      expect(sameDay(cellToDate(year, month, cells[cells.length - 1]), end)).toBe(true);

      cells.forEach((cell, index) => {
        const date = cellToDate(year, month, cell);
        expect(headersOf(el)[index % 7][0]).toBe(SHORT[date.getDay()]);
        const { outside, month: cellMonth } = cellParts(cell);
        expect(outside).toBe(cellMonth !== month);
      });
    }

    expect(window.document.querySelectorAll(".outside .bMonth0").length).toBe(0);
    for (const ayyamDay of ayyam) {
      const cell = window.document.getElementById(`igd${ayyamDay.month}_${ayyamDay.day}`);
      expect(cell, `${ayyamDay.month + 1}/${ayyamDay.day}`).toBeTruthy();
      expect(cell.querySelector(".bMonth0")).toBeTruthy();
      expect(cell.querySelector(".morn .bDay").textContent).toContain(String(ayyamDay.bDay));
      const cells = dayCells(monthEl(window, ayyamDay.month));
      const index = cells.findIndex((el) => el === cell);
      const date = new Date(year, ayyamDay.month, ayyamDay.day);
      expect(headersOf(monthEl(window, ayyamDay.month))[index % 7][0]).toBe(SHORT[date.getDay()]);
    }

    // Naw-Rúz and the other March holy days still mark a cell.
    expect(monthEl(window, 2).querySelector(".hdDayHS, .hdDayHO")).toBeTruthy();
  });

  it("puts the week-start control on the open month header, beside the title and place", () => {
    show("6");
    const open = monthEl(window, 0);
    const head = open.querySelector(".monthHead");
    expect(head.querySelector("#weekStartHolder")).toBeTruthy();
    expect(head.querySelector(".monthTitles .caption").textContent).toContain("January 2026");
    expect(head.querySelector(".monthTitles .placeName").textContent).toBe("Haifa");
    expect(monthEl(window, 5).querySelector("#weekStartHolder")).toBeNull();

    show("1");
    expect(monthEl(window, 0).querySelector(".monthHead > #weekStartHolder")).toBeTruthy();
    expect(window.document.querySelectorAll("#weekStartHolder").length).toBe(1);
  });

  it("rebuilds the open year when the week start changes, and an unknown value stays Saturday", () => {
    show("0");
    const sundayStart = cellParts(dayCells(monthEl(window, 0))[0]);
    show("1");
    const mondayStart = cellParts(dayCells(monthEl(window, 0))[0]);
    expect(mondayStart).not.toEqual(sundayStart);

    show("friday");
    expect(headersOf(monthEl(window, 1))[0]).toEqual(["Sat", "Jalal"]);
    expect(headersOf(monthEl(window, 11))[0]).toEqual(["Sat", "Jalal"]);
  });
});

describe("week start messages", () => {
  const root = "public/_locales";
  const langs = fs.readdirSync(root).filter((name) => fs.statSync(path.join(root, name)).isDirectory());

  function messages(lang) {
    let combined = {};
    for (const file of ["messages.json", "messages2.json", "messages3.json", "messages4.json"]) {
      const full = path.join(root, lang, file);
      if (!fs.existsSync(full)) continue;
      combined = { ...combined, ...JSON.parse(fs.readFileSync(full, "utf8")) };
    }
    return combined;
  }

  it("gives every locale a label and the three weekday options", () => {
    expect(langs.length).toBeGreaterThan(10);
    for (const lang of langs) {
      const table = messages(lang);
      for (const key of ["weekStartOption", "weekStartSaturday", "weekStartSunday", "weekStartMonday"]) {
        expect(table[key] && table[key].message, `${lang} ${key}`).toBeTruthy();
      }
    }
    const english = messages("en");
    expect(english.weekStartOption.message).toBe("Week starts: ");
    expect(english.weekStartSaturday.message).toBe("Saturday");
    expect(english.weekStartSunday.message).toBe("Sunday");
    expect(english.weekStartMonday.message).toBe("Monday");

    const original = JSON.parse(fs.readFileSync(path.join(root, "en", "messagesAllOriginal.json"), "utf8"));
    expect(original.weekStartSaturday.message).toBe("Saturday");
    expect(original.weekStartOption.message).toBe("Week starts: ");
  });

  it("is hidden in the print styles", () => {
    const popup = fs.readFileSync("styles/popup.less", "utf8");
    const greg = fs.readFileSync("styles/calGreg.less", "utf8");
    const popupPrint = popup.slice(popup.indexOf("@media print"));
    expect(popupPrint).toContain("#weekStartHolder");
    expect(popupPrint).toContain(".NoPrint");
    const gregPrint = greg.slice(greg.lastIndexOf("@media print"));
    expect(gregPrint).toMatch(/#weekStartHolder\s*\{[^}]*display:\s*none\s*!important/);
  });
});
