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

  it("puts the page 2 buttons inside the block that print already hides", () => {
    const includeWhat = popupHtml.slice(popupHtml.indexOf('id="includeWhat"'), popupHtml.indexOf('id="eventStart"'));
    expect(includeWhat).toContain('id="btnEventsHdWork"');
    expect(includeWhat).toContain('data-msg="btnPlannerHelperHD1"');
    expect(includeWhat).toContain('id="btnEventsHdAll"');
    expect(includeWhat).toContain('data-msg="btnPlannerHelperHD2"');
    expect(includeWhat.indexOf("btnEventsHdWork")).toBeLessThan(includeWhat.indexOf("btnEventsHdAll"));
  });

  it("keeps the English helper labels and adds the export checkbox string", () => {
    const messages = JSON.parse(fs.readFileSync("public/_locales/en/messages.json", "utf8"));
    const messages2 = JSON.parse(fs.readFileSync("public/_locales/en/messages2.json", "utf8"));
    expect(messages.btnPlannerHelperHD1.message).toBe("Holy Days (no work)");
    expect(messages.btnPlannerHelperHD2.message).toBe("All Holy Days");
    expect(messages2.exportOnlyWorkSuspended.message).toBe("Only work-suspended Holy Days");
  });
});

describe("work-suspended presentation", () => {
  let css = "";

  it("shows only HS rows when WorkSuspended is set, in light and dark", async () => {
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
      <table id="specialListsTable" class="HolyDays Feasts">
        <tbody>
          <tr class="HS H" id="suspended"><td>Naw-Rúz</td></tr>
          <tr class="HO H" id="other"><td>Covenant</td></tr>
          <tr class="M" id="feast"><td>Feast</td></tr>
        </tbody>
      </table>
      <span class="eventsHolyDayScope">
        <button class="button" id="idle">Holy Days (no work)</button>
        <button class="button active" id="on">All Holy Days</button>
      </span>`,
      { url: "https://example.test/popup.html" }
    );
    const { document, getComputedStyle } = page.window;
    const shown = (id) => getComputedStyle(document.getElementById(id)).display;

    expect(shown("suspended")).toBe("table-row");
    expect(shown("other")).toBe("table-row");
    expect(shown("feast")).toBe("table-row");

    document.getElementById("specialListsTable").classList.add("WorkSuspended");
    expect(shown("suspended")).toBe("table-row");
    expect(shown("other")).toBe("none");
    expect(shown("feast")).toBe("table-row");

    document.documentElement.setAttribute("data-theme", "light");
    const on = document.getElementById("on");
    const idle = document.getElementById("idle");
    expect(getComputedStyle(on).backgroundColor).toBe("rgb(47, 111, 58)");
    expect(getComputedStyle(on).color).toBe("rgb(255, 255, 255)");
    expect(getComputedStyle(idle).color).toBe("rgb(47, 107, 50)");

    document.documentElement.setAttribute("data-theme", "dark");
    expect(getComputedStyle(on).backgroundColor).toBe("rgb(134, 239, 172)");
    expect(getComputedStyle(on).color).toBe("rgb(20, 83, 45)");
    expect(getComputedStyle(idle).color).toBe("rgb(187, 247, 208)");

    expect(css).toMatch(/@media print[\s\S]*#includeWhat,\s*#askShowPointer\s*\{\s*display:\s*none/);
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
