import fs from "node:fs";
import vm from "node:vm";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

describe("popup", () => {
  it("loads the page and the DOM helper", () => {
    const html = fs.readFileSync("entrypoints/popup.html", "utf8");
    expect(html).toContain('src="/dom.js"');
    expect(html).not.toContain("jquery");

    const page = new JSDOM(html, { url: "chrome-extension://test/popup.html", runScripts: "dangerously" });
    const { window } = page;
    const code = fs.readFileSync("public/dom.js", "utf8");
    vm.runInContext(code, page.getInternalVMContext(), { filename: "public/dom.js" });

    const dom = window.dom;
    expect(typeof dom).toBe("function");
    expect(dom("#mainBody").length).toBe(1);
    expect(dom("#todayLang").length).toBe(1);
    expect(dom("#btnTheme").length).toBe(1);
    expect(dom("#btnPageReminders").length).toBe(1);
    expect(dom("#pageDay").length).toBe(1);

    const printButton = dom("#btnPrint");
    printButton.hide();
    expect(window.getComputedStyle(printButton[0]).display).toBe("none");
    printButton.show();
    expect(window.getComputedStyle(printButton[0]).display).not.toBe("none");
  });
});
