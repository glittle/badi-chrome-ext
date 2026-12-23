import fs from "node:fs";
import vm from "node:vm";
import { JSDOM } from "jsdom";
import less from "less";
import { describe, expect, it } from "vitest";
import { loadExtensionScripts } from "./load-scripts.js";

const context = loadExtensionScripts(["public/holyDays.js"]);
const engine = context.HolyDays();

const fixedSuspended = [
  ["HolyDay_NawRuz", "1.1"],
  ["HolyDay_Ridvan1", "2.13"],
  ["HolyDay_Ridvan9", "3.2"],
  ["HolyDay_Ridvan12", "3.5"],
  ["HolyDay_DeclBab", "4.8"],
  ["HolyDay_AscBaha", "4.13"],
  ["HolyDay_Martyrdom", "6.17"],
];

const otherHolyDays = [
  ["HolyDay_Covenant", "14.4"],
  ["HolyDay_AscAbdul", "14.6"],
];

function listed(dayInfo) {
  return [dayInfo.NameEn, dayInfo.BDateCode];
}

function holyDays(year) {
  return engine.prepareDateInfos(year).filter((dayInfo) => dayInfo.Type && dayInfo.Type.charAt(0) === "H");
}

describe("work-suspended Holy Days", () => {
  it.each([
    [181, ["HolyDay_BirthBab", "12.19"], ["HolyDay_BirthBaha", "13.1"]],
    [182, ["HolyDay_BirthBab", "12.8"], ["HolyDay_BirthBaha", "12.9"]],
  ])("year %s has the 9 work-suspended days and not the other 2", (year, birthBab, birthBaha) => {
    const days = holyDays(year);
    const suspended = days.filter((dayInfo) => context.isWorkSuspendedHolyDay(dayInfo));
    const kept = days.filter((dayInfo) => context.holyDayPassesWorkFilter(dayInfo, true));
    const all = days.filter((dayInfo) => context.holyDayPassesWorkFilter(dayInfo, false));

    expect(suspended.map(listed)).toEqual([...fixedSuspended, birthBab, birthBaha]);
    expect(kept.map(listed)).toEqual(suspended.map(listed));
    expect(all.map(listed)).toEqual([...suspended.map(listed), ...otherHolyDays]);
    expect(days.filter((dayInfo) => dayInfo.Type === "HO").map(listed)).toEqual(otherHolyDays);

    // The Planner button selects the first 9 Holy Day options, which are these
    // same days once the year is sorted.
    expect(days.slice(0, 9).every((dayInfo) => dayInfo.Type === "HS")).toBe(true);
    expect(days.slice(9).map((dayInfo) => dayInfo.Type)).toEqual(["HO", "HO"]);
    expect(context.holyDayExportCount(true)).toBe(9);
    expect(context.holyDayExportCount(false)).toBe(11);

    for (const dayInfo of suspended) {
      const [month, day] = dayInfo.BDateCode.split(".").map(Number);
      expect(dayInfo.GDate.getTime()).toBe(engine.getGDate(year, month, day).getTime());
    }
  });

  it("places Naw-Rúz 181 and 182 on 20 March", () => {
    const nawRuz181 = holyDays(181).find((dayInfo) => dayInfo.NameEn === "HolyDay_NawRuz");
    const nawRuz182 = holyDays(182).find((dayInfo) => dayInfo.NameEn === "HolyDay_NawRuz");
    expect(nawRuz181.GDate.getFullYear()).toBe(2024);
    expect(nawRuz181.GDate.getMonth()).toBe(2);
    expect(nawRuz181.GDate.getDate()).toBe(20);
    expect(nawRuz182.GDate.getFullYear()).toBe(2025);
    expect(nawRuz182.GDate.getMonth()).toBe(2);
    expect(nawRuz182.GDate.getDate()).toBe(20);
  });
});

describe("events and export controls", () => {
  const popupHtml = fs.readFileSync("entrypoints/popup.html", "utf8");

  it("puts three independent Show checkboxes inside the block that print already hides", () => {
    const includeWhat = popupHtml.slice(popupHtml.indexOf('id="includeWhat"'), popupHtml.indexOf('id="eventStart"'));
    expect(includeWhat).not.toContain("btnEventsHdWork");
    expect(includeWhat).not.toContain("btnEventsHdAll");
    expect(includeWhat).toContain('id="includeFeasts"');
    expect(includeWhat).toContain('id="includeHolyDays"');
    expect(includeWhat).toContain('id="includeOtherHolyDays"');
    expect(includeWhat).toContain('data-msg="btnPlannerHelperHD1,extractAccessKeyFor:includeHolyDays"');
    expect(includeWhat).toContain('data-msg="includeOtherHolyDays,extractAccessKeyFor:includeOtherHolyDays"');
    expect(includeWhat.indexOf("includeFeasts")).toBeLessThan(includeWhat.indexOf("includeHolyDays"));
    expect(includeWhat.indexOf("includeHolyDays")).toBeLessThan(includeWhat.indexOf("includeOtherHolyDays"));
  });

  it("keeps the English helper labels and adds the export checkbox string", () => {
    const messages = JSON.parse(fs.readFileSync("public/_locales/en/messages.json", "utf8"));
    const messages2 = JSON.parse(fs.readFileSync("public/_locales/en/messages2.json", "utf8"));
    expect(messages.btnPlannerHelperHD1.message).toBe("Holy Days (no work)");
    expect(messages.btnPlannerHelperHD2.message).toBe("All Holy Days");
    expect(messages2.includeOtherHolyDays.message).toBe("<u>O</u>ther Holy Days");
    expect(messages2.exportOnlyWorkSuspended.message).toBe("Only work-suspended Holy Days");
  });

  it("copies a saved Holy Days choice onto Other Holy Days, and defaults new installs to checked", () => {
    const shared = loadExtensionScripts(["public/shared.js"], { browser: { storage: { local: {}, sync: {} } } });
    expect(shared.defaultIncludeOtherHolyDays(undefined, true)).toBe(true);
    expect(shared.defaultIncludeOtherHolyDays(undefined, false)).toBe(false);
    expect(shared.defaultIncludeOtherHolyDays(undefined, undefined)).toBe(true);
    expect(shared.defaultIncludeOtherHolyDays(false, true)).toBe(false);
  });
});

describe("work-suspended presentation", () => {
  let css = "";

  it("shows HS and HO rows from separate checkboxes, in light and dark", async () => {
    const source = fs.readFileSync("styles/popup.less", "utf8");
    css = (
      await less.render(source, {
        filename: "styles/popup.less",
        paths: ["styles"],
        rewriteUrls: "off",
      })
    ).css;

    const page = new JSDOM(
      `<style>${css}</style>
      <span id="includeWhat">
        <span>Show</span>
        <label id="feastLabel"><input type="checkbox" id="includeFeasts" /></label>
        <label id="workLabel"><input type="checkbox" id="includeHolyDays" /></label>
        <label id="otherLabel"><input type="checkbox" id="includeOtherHolyDays" /></label>
      </span>
      <table id="specialListsTable" class="HolyDays">
        <thead><tr><th class="forHD" id="hdHead">Suspend</th><th class="forFeast" id="feastHead">Feast</th></tr></thead>
        <tbody>
          <tr class="HS H" id="suspended"><td>Naw-Rúz</td></tr>
          <tr class="HO H" id="other"><td>Covenant</td></tr>
          <tr class="M" id="feast"><td>Feast</td></tr>
        </tbody>
      </table>`,
      { url: "https://example.test/popup.html" }
    );
    const { document, getComputedStyle } = page.window;
    const shown = (id) => getComputedStyle(document.getElementById(id)).display;
    const table = document.getElementById("specialListsTable");

    expect(shown("suspended")).toBe("table-row");
    expect(shown("other")).toBe("none");
    expect(shown("feast")).toBe("none");
    expect(shown("hdHead")).toBe("table-cell");

    table.classList.remove("HolyDays");
    table.classList.add("OtherHolyDays");
    expect(shown("suspended")).toBe("none");
    expect(shown("other")).toBe("table-row");
    expect(shown("feast")).toBe("none");
    expect(shown("hdHead")).toBe("table-cell");
    expect(shown("feastHead")).toBe("none");

    table.classList.add("HolyDays", "Feasts");
    expect(shown("suspended")).toBe("table-row");
    expect(shown("other")).toBe("table-row");
    expect(shown("feast")).toBe("table-row");

    const labelDisplay = getComputedStyle(document.getElementById("workLabel")).display;
    expect(["inline-flex", "flex"]).toContain(labelDisplay);
    expect(getComputedStyle(document.getElementById("feastLabel")).display).toBe(labelDisplay);
    expect(getComputedStyle(document.getElementById("otherLabel")).display).toBe(labelDisplay);
    expect(getComputedStyle(document.getElementById("includeWhat")).alignItems).toBe("center");

    document.documentElement.setAttribute("data-theme", "light");
    expect(getComputedStyle(document.getElementById("includeHolyDays")).accentColor).toBe("rgb(47, 111, 58)");
    document.documentElement.setAttribute("data-theme", "dark");
    expect(getComputedStyle(document.getElementById("includeOtherHolyDays")).accentColor).toBe("rgb(134, 239, 172)");

    expect(css).toMatch(/@media print[\s\S]*#includeWhat,\s*#askShowPointer,\s*#weekStartHolder\s*\{\s*display:\s*none/);
    expect(css).not.toContain("WorkSuspended");
  });
});

describe("export page filter", () => {
  it("adds the checkbox under Holy Days, saves it, and counts 9 days when it is on", async () => {
    const html = `<div id="pageExporter">
      <div class="exportOptionList"></div>
      <input id="exporterName" />
      <select id="exporterDateRange">
        <option id="exportRange_Badi_0"></option>
        <option id="exportRange_Badi_1"></option>
        <option id="exportRange_Greg_0"></option>
        <option id="exportRange_Greg_1"></option>
      </select>
      <input id="exporterIncludeAlert" type="checkbox" value="location" />
      <select id="exporterIncludeAlertMin"></select>
      <span id="exportNum"></span>
      <button id="btnQuickPick1" type="button"></button>
      <button id="btnQuickPick2" type="button"></button>
      <button id="btnQuickPick3" type="button"></button>
      <button id="btnQuickPickClear" type="button"></button>
      <button id="btnExportFile" type="button"></button>
      <button id="btnExportGoogle" type="button"></button>
      <button id="btnExportTest" type="button"></button>
      <button id="btnHideSample" type="button"></button>
      <textarea id="exporterTest"></textarea>
    </div>`;
    const page = new JSDOM(html, { url: "chrome-extension://test/popup.html", runScripts: "dangerously" });
    const vmContext = page.getInternalVMContext();
    vm.runInContext(fs.readFileSync("public/dom.js", "utf8"), vmContext, { filename: "public/dom.js" });
    vm.runInContext(fs.readFileSync("public/holyDays.js", "utf8"), vmContext, { filename: "public/holyDays.js" });

    const store = { exporter_WorkSuspended: true, exporter_Hd_AllDay: true };
    vm.runInContext(
      `this.__store = ${JSON.stringify(store)};
      this.syncStorageKey = { exporter_alertMinutes: "exporter_alertMinutes" };
      this.common = { exporter_exporterName: "Badi", exporter_exporterDateRange: "", exporter_alertMinutes: "B0" };
      this._di = { currentYear: 2026, bYear: 183 };
      this.getFromStorageSyncAsync = async (key, fallback) => (Object.prototype.hasOwnProperty.call(this.__store, key) ? this.__store[key] : fallback);
      this.putInStorageSyncAsync = async (key, value) => { this.__store[key] = value; };
      this.getMessage = (key) => ({ exportOption_Hd: "Holy Days <em>(11 days)</em>", exportOnlyWorkSuspended: "Only work-suspended Holy Days" }[key] || key);
      this.localizeHtml = (host, fn) => {
        const root = typeof host === "string" ? document.querySelector(host) : document;
        root.querySelectorAll("[data-msg]").forEach((el) => {
          const key = String(el.getAttribute("data-msg")).split(",")[0];
          let value = getMessage(key);
          if (fn) value = fn(value);
          el.innerHTML = value;
        });
      };
      String.prototype.filledWith = function (...args) {
        const values = typeof args[0] === "object" && args.length === 1 ? args[0] : args;
        return this.replace(/\\{([^{}]+)\\}/g, (_, token) => (values[token] == null ? "" : String(values[token])));
      };
      String.prototype.filledWithEach = function (arr) {
        return arr.map((item) => this.filledWith(item)).join("");
      };`,
      vmContext
    );
    vm.runInContext(
      `${fs.readFileSync("public/pageExporter.js", "utf8")}\nthis.PageExporter = PageExporter;\n`,
      vmContext,
      { filename: "public/pageExporter.js" }
    );
    vm.runInContext("this.__exporter = PageExporter();", vmContext);
    await new Promise((resolve) => setTimeout(resolve, 0));

    const { document } = page.window;
    const values = [...document.querySelectorAll(".exportOptionList input")].map((input) => input.value);
    const hdAll = values.indexOf("Hd_AllDay");
    expect(values[hdAll - 1]).toBe("WorkSuspended");
    expect(values[hdAll + 1]).toBe("Hd_Sun");
    expect(values[values.indexOf("Hd_Start") + 1]).toBe("Feast_AllDay");
    expect(document.querySelector("#exporterWorkSuspended").checked).toBe(true);
    expect(document.querySelector("#exporterWorkSuspended").closest("label").className).toBe("");
    expect(document.querySelector("#exporterWorkSuspended + span").textContent).toBe("Only work-suspended Holy Days");
    expect(document.querySelector(".exportHdTitle").textContent).toBe("Holy Days (9 days)");
    expect(document.querySelector('input[value="Hd_AllDay"]').checked).toBe(true);
    expect(page.window.dom('input[value="Hd_AllDay"]').data("num")).toBe(9);
    expect(document.getElementById("exportNum").textContent).toBe("9");

    document.getElementById("btnQuickPick1").click();
    expect(document.querySelector("#exporterWorkSuspended").checked).toBe(true);
    expect(page.window.__store.exporter_WorkSuspended).toBe(true);
    expect(document.querySelector('input[value="Hd_AllDay"]').checked).toBe(true);

    document.getElementById("btnQuickPickClear").click();
    expect(document.querySelector("#exporterWorkSuspended").checked).toBe(false);
    expect(page.window.__store.exporter_WorkSuspended).toBe(false);
    expect(document.querySelector(".exportHdTitle").textContent).toBe("Holy Days (11 days)");
    expect(page.window.dom('input[value="Hd_AllDay"]').data("num")).toBe(11);
  });
});

describe("export file contents for Badí year 182", () => {
  const scripts = [
    "public/dom.js",
    "public/third-party/dayjs.min.js",
    "public/third-party/utc.js",
    "public/third-party/timezone.js",
    "public/third-party/tz-lookup.js",
    "public/location-time.js",
    "public/suncalc.js",
    "public/holyDays.js",
    "public/shared.js",
  ];

  function englishMessages() {
    const merged = {};
    for (const name of ["messages.json", "messages2.json", "messages3.json", "messages4.json"]) {
      const file = JSON.parse(fs.readFileSync(`public/_locales/en/${name}`, "utf8"));
      for (const [key, value] of Object.entries(file)) merged[key.toLowerCase()] = value.message;
    }
    return merged;
  }

  function unfold(text) {
    return text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");
  }

  function withoutGenerationStamps(text) {
    return unfold(text)
      .replace(/^DTSTAMP:.*$/gm, "DTSTAMP:")
      .replace(/^LAST-MODIFIED:.*$/gm, "LAST-MODIFIED:");
  }

  function vevents(text) {
    return unfold(text)
      .split("BEGIN:VEVENT")
      .slice(1)
      .map((chunk) => {
        const body = chunk.split("END:VEVENT")[0];
        const entry = {};
        for (const line of body.split("\n")) {
          const splitAt = line.indexOf(":");
          if (splitAt > 0) entry[line.slice(0, splitAt)] = line.slice(splitAt + 1);
        }
        return entry;
      });
  }

  function localYmd(date) {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
  }

  it("writes the ics download for both Holy Day sets without changing Feasts or the Fast", async () => {
    const html = `<div id="pageExporter">
      <div class="exportOptionList"></div>
      <input id="exporterName" />
      <select id="exporterDateRange">
        <option id="exportRange_Badi_0"></option>
        <option id="exportRange_Badi_1"></option>
        <option id="exportRange_Greg_0"></option>
        <option id="exportRange_Greg_1"></option>
      </select>
      <select id="eventStart"><option value="1930">7:30 pm</option></select>
      <input id="exporterIncludeAlert" type="checkbox" value="location" />
      <select id="exporterIncludeAlertMin"></select>
      <span id="exportNum"></span>
      <button id="btnQuickPick1" type="button"></button>
      <button id="btnQuickPick2" type="button"></button>
      <button id="btnQuickPick3" type="button"></button>
      <button id="btnQuickPickClear" type="button"></button>
      <button id="btnExportFile" type="button"></button>
      <button id="btnExportGoogle" type="button"></button>
      <button id="btnExportTest" type="button"></button>
      <button id="btnHideSample" type="button"></button>
      <textarea id="exporterTest"></textarea>
    </div>`;
    const page = new JSDOM(html, { url: "https://example.test/popup.html", runScripts: "dangerously" });
    const vmContext = page.getInternalVMContext();
    for (const file of scripts) {
      vm.runInContext(fs.readFileSync(file, "utf8"), vmContext, { filename: file });
    }

    const downloads = [];
    vmContext.HTMLAnchorElement.prototype.click = function click() {
      const href = this.getAttribute("href") || "";
      const comma = href.indexOf(",");
      downloads.push({
        name: this.getAttribute("download"),
        text: decodeURIComponent(href.slice(comma + 1)),
      });
    };

    const store = {};
    vmContext.browser = {
      storage: {
        sync: {
          async get(key) {
            if (typeof key !== "string") return {};
            return Object.prototype.hasOwnProperty.call(store, key) ? { [key]: store[key] } : {};
          },
          async set(obj) {
            Object.assign(store, obj);
          },
          async remove(key) {
            delete store[key];
          },
        },
        local: {
          async get() {
            return {};
          },
          async set() {},
          async remove() {},
        },
      },
    };
    vmContext._rawMessages = englishMessages();
    vmContext._cachedMessages = {};
    vmContext.common.locationLat = 32.82;
    vmContext.common.locationLong = 34.99;
    vmContext.common.locationName = "Haifa";
    vmContext.common.locationKnown = true;
    vmContext.assignLocationTimeZone();
    vmContext.common.useArNames = false;
    vmContext.common.numberFormatter = new Intl.NumberFormat("en", { useGrouping: false, maximumFractionDigits: 4 });
    vmContext.common.exporter_exporterName = "Badí Calendar";
    vmContext.common.exporter_exporterDateRange = "Badi182";
    vmContext.common.exporter_alertMinutes = "B0";
    vmContext._di = { currentYear: 2025, bYear: 182 };
    const msg = (key) => vmContext.getMessage(key);
    const split = vmContext.splitSeparator;
    vmContext.bMonthNameAr = msg("bMonthNameAr").split(split);
    vmContext.bMonthMeaning = msg("bMonthMeaning").split(split);
    vmContext.bWeekdayNameAr = msg("bWeekdayNameAr").split(split);
    vmContext.bWeekdayMeaning = msg("bWeekdayMeaning").split(split);
    vmContext.bYearInVahidNameAr = msg("bYearInVahidNameAr").split(split);
    vmContext.bYearInVahidMeaning = msg("bYearInVahidMeaning").split(split);
    vmContext.gWeekdayLong = msg("gWeekdayLong").split(split);
    vmContext.gWeekdayShort = msg("gWeekdayShort").split(split);
    vmContext.gMonthLong = msg("gMonthLong").split(split);
    vmContext.gMonthShort = msg("gMonthShort").split(split);
    vmContext.ordinal = msg("ordinal").split(split);
    vmContext.ordinalNames = msg("ordinalNames").split(split);
    vmContext.elements = msg("elements").split(split);
    vmContext.use24HourClock = false;
    vmContext._holyDaysEngine = vmContext.HolyDays();
    vmContext.dayjs.extend(vmContext.dayjs_plugin_utc);
    vmContext.dayjs.extend(vmContext.dayjs_plugin_timezone);

    vm.runInContext(
      `${fs.readFileSync("public/pageExporter.js", "utf8")}\nthis.PageExporter = PageExporter;\n`,
      vmContext,
      { filename: "public/pageExporter.js" }
    );
    vm.runInContext("this.__exporter = PageExporter();", vmContext);
    await new Promise((resolve) => setTimeout(resolve, 30));

    const expected = vmContext._holyDaysEngine
      .prepareDateInfos(182)
      .filter((dayInfo) => dayInfo.Type && dayInfo.Type.charAt(0) === "H")
      .map((dayInfo) => ({
        name: msg(dayInfo.NameEn),
        code: dayInfo.BDateCode,
        type: dayInfo.Type,
        date: localYmd(dayInfo.GDate),
      }));
    expect(expected.filter((day) => day.type === "HS")).toHaveLength(9);
    expect(expected.filter((day) => day.type === "HO").map((day) => day.name)).toEqual([
      "Day of the Covenant",
      "Ascension of `Abdu'l-Bahá",
    ]);

    function selectSet(values, workSuspended) {
      vmContext.document.querySelectorAll(".exportOptionList input").forEach((input) => {
        input.checked = values.includes(input.value);
        input.dispatchEvent(new vmContext.Event("change", { bubbles: true }));
      });
      const filter = vmContext.document.getElementById("exporterWorkSuspended");
      filter.checked = workSuspended;
      filter.dispatchEvent(new vmContext.Event("change", { bubbles: true }));
    }

    function produce(label) {
      const before = downloads.length;
      vmContext.document.getElementById("btnExportFile").click();
      vmContext.document.getElementById("btnExportTest").click();
      const file = downloads[before];
      expect(file.name.endsWith(".ics"), label).toBe(true);
      const copied = vmContext.document.getElementById("exporterTest").value;
      expect(withoutGenerationStamps(copied).trim(), label).toBe(withoutGenerationStamps(file.text).trim());
      return file;
    }

    selectSet(["Hd_AllDay", "Feast_AllDay", "Fast_SunriseToSunset"], false);
    const allDayOff = produce("all-day off");
    selectSet(["Hd_AllDay", "Feast_AllDay", "Fast_SunriseToSunset"], true);
    const allDayOn = produce("all-day on");
    selectSet(["Hd_Start", "Feast_Usual"], false);
    const timedOff = produce("timed off");
    selectSet(["Hd_Start", "Feast_Usual"], true);
    const timedOn = produce("timed on");

    const googleBefore = downloads.length;
    vmContext.document.getElementById("btnExportGoogle").click();
    expect(downloads.length).toBe(googleBefore);

    function classify(file) {
      const events = vevents(file.text);
      const uids = events.map((event) => event.UID);
      expect(new Set(uids).size, file.name).toBe(uids.length);
      const holy = [];
      const feasts = [];
      const fasts = [];
      for (const event of events) {
        const summary = event.SUMMARY;
        if (expected.some((day) => day.name === summary)) holy.push(event);
        else if (summary.startsWith("Feast of ")) feasts.push(event);
        else fasts.push(event);
      }
      return { events, holy, feasts, fasts };
    }

    function holyList(parsed, dateKey) {
      return parsed.holy.map((event) => {
        const known = expected.find((day) => day.name === event.SUMMARY);
        const raw = event[dateKey] || "";
        return { name: event.SUMMARY, date: known.date, code: known.code, type: known.type, stamp: raw };
      });
    }

    const offDay = classify(allDayOff);
    const onDay = classify(allDayOn);
    expect(offDay.holy).toHaveLength(11);
    expect(onDay.holy).toHaveLength(9);
    expect(offDay.feasts).toHaveLength(19);
    expect(onDay.feasts.map((event) => event.UID)).toEqual(offDay.feasts.map((event) => event.UID));
    expect(offDay.fasts).toHaveLength(19);
    expect(onDay.fasts.map((event) => event.UID)).toEqual(offDay.fasts.map((event) => event.UID));
    expect(offDay.events).toHaveLength(11 + 19 + 19);
    expect(onDay.events).toHaveLength(9 + 19 + 19);

    for (const event of offDay.holy) {
      const known = expected.find((day) => day.name === event.SUMMARY);
      expect(event["DTSTART;VALUE=DATE"], known.name).toBe(known.date.replace(/-/g, ""));
    }
    expect(onDay.holy.map((event) => event.SUMMARY)).toEqual(expected.filter((day) => day.type === "HS").map((day) => day.name));
    expect(onDay.holy.map((event) => event.SUMMARY)).not.toContain("Day of the Covenant");
    expect(onDay.holy.map((event) => event.SUMMARY)).not.toContain("Ascension of `Abdu'l-Bahá");
    expect(onDay.holy.map((event) => event.SUMMARY)).toEqual(expect.arrayContaining(["Birth of the Báb", "Birth of Bahá'u'lláh"]));

    const offTimed = classify(timedOff);
    const onTimed = classify(timedOn);
    expect(offTimed.holy).toHaveLength(11);
    expect(onTimed.holy).toHaveLength(9);
    expect(onTimed.feasts.map((event) => `${event.SUMMARY}|${event.DTSTART}|${event.DTEND}`)).toEqual(
      offTimed.feasts.map((event) => `${event.SUMMARY}|${event.DTSTART}|${event.DTEND}`)
    );
    expect(offTimed.fasts).toHaveLength(0);
    expect(onTimed.fasts).toHaveLength(0);

    const timedByName = Object.fromEntries(offTimed.holy.map((event) => [event.SUMMARY, event]));
    // Expected ICS stamps follow the saved place (Haifa / Asia/Jerusalem), not
    // the computer clock. SS2 is two hours after sunset in that zone, rounded
    // down to the previous half hour, with seconds cleared.
    const checks = vmContext.eval(`(${function expectedTimes() {
      const format = (date) =>
        `${date
          .toJSON()
          .replace(/[-:]/g, "")
          .split(".")[0]}Z`;
      const days = _holyDaysEngine.prepareDateInfos(182).filter((dayInfo) => dayInfo.Type && dayInfo.Type.charAt(0) === "H");
      return days.map((dayInfo) => {
        const noon = new Date(dayInfo.GDate.getTime());
        noon.setHours(12, 0, 0, 0);
        const di = getDateInfo(noon);
        let targetTime = dayInfo.Time || "1930";
        let startTime;
        if (targetTime === "SS2") {
          startTime = twoHoursAfterSunset(di.frag1SunTimes.sunset);
        } else {
          let adjust = 0;
          if (targetTime.slice(-1) === "S") {
            targetTime = targetTime.slice(0, 4);
            adjust = inStandardTime(di.frag1) ? 0 : 1;
          }
          startTime = meetingInstant(
            di.frag1,
            +targetTime.slice(0, 2) + adjust,
            +targetTime.slice(-2),
            di.frag1SunTimes.sunset
          );
        }
        return { name: getMessage(dayInfo.NameEn), start: format(startTime), end: format(startTime) };
      });
    }})()`);
    for (const check of checks) {
      expect(timedByName[check.name].DTSTART, check.name).toBe(check.start);
      expect(timedByName[check.name].DTEND, check.name).toBe(check.end);
    }
    expect(timedByName["First Day of Ridván"].DTSTART).toBe("20250420T130000Z");
    expect(timedByName["Declaration of the Báb"].DTSTART).toBe("20250522T183000Z");
    for (const event of onTimed.holy) {
      const match = offTimed.holy.find((other) => other.SUMMARY === event.SUMMARY);
      expect(event.DTSTART).toBe(match.DTSTART);
      expect(event.DTEND).toBe(match.DTEND);
    }

    const outDir = "/opt/cursor/artifacts";
    const samples = [
      ["badi-182-filter-off.ics", allDayOff],
      ["badi-182-filter-on.ics", allDayOn],
      ["badi-182-filter-off-observation-time.ics", timedOff],
      ["badi-182-filter-on-observation-time.ics", timedOn],
    ];
    if (fs.existsSync(outDir)) {
      for (const [name, file] of samples) fs.writeFileSync(`${outDir}/${name}`, file.text);
    }
    const summary = {
      allDayOff: holyList(offDay, "DTSTART;VALUE=DATE"),
      allDayOn: holyList(onDay, "DTSTART;VALUE=DATE"),
      timedOff: offTimed.holy.map((event) => ({ name: event.SUMMARY, start: event.DTSTART, end: event.DTEND })),
      feastCount: offDay.feasts.length,
      fastCount: offDay.fasts.length,
    };
    fs.writeFileSync("/tmp/export-holy-day-summary.json", JSON.stringify(summary, null, 2));
    expect(summary.allDayOn.map((day) => day.code)).toEqual(expected.filter((day) => day.type === "HS").map((day) => day.code));
  });
});
