import fs from "node:fs";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

function loadMenuFns(extra = {}) {
  const source = fs.readFileSync("public/popup.js", "utf8");
  const start = source.indexOf("const SIDE_MENU_COLLAPSE_BELOW");
  const end = source.indexOf("const _remindersEnabled");
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  const sandbox = {
    window: { innerWidth: 900, matchMedia() {} },
    document: { querySelector() { return null; }, documentElement: { clientWidth: 900 } },
    _inTab: false,
    ...extra,
  };
  vm.createContext(sandbox);
  vm.runInContext(
    `${source.slice(start, end)}\nthis.api = { SIDE_MENU_COLLAPSE_BELOW, sideMenuShouldCollapse, dismissCollapsedSideMenu, releaseCollapsedSideMenu };`,
    sandbox
  );
  return sandbox;
}

function fakeButtons(open) {
  const classes = new Set();
  return {
    classes,
    classList: {
      add(name) {
        classes.add(name);
      },
      remove(...names) {
        names.forEach((name) => classes.delete(name));
      },
      contains(name) {
        return classes.has(name);
      },
    },
    matches(selector) {
      return selector === ":hover" && open.hover;
    },
  };
}

describe("side menu breakpoint", () => {
  it("collapses a full tab below 1040px and keeps the popup collapsed at any width", () => {
    const { api } = loadMenuFns();
    expect(api.SIDE_MENU_COLLAPSE_BELOW).toBe(1040);
    expect(api.sideMenuShouldCollapse(true, 400)).toBe(true);
    expect(api.sideMenuShouldCollapse(true, 900)).toBe(true);
    expect(api.sideMenuShouldCollapse(true, 1039)).toBe(true);
    expect(api.sideMenuShouldCollapse(true, 1040)).toBe(false);
    expect(api.sideMenuShouldCollapse(true, 1280)).toBe(false);
    expect(api.sideMenuShouldCollapse(false, 2000)).toBe(true);
  });

  it("closes the narrow-tab overlay after a choice and clears it when the window widens", () => {
    const open = { hover: true };
    const buttons = fakeButtons(open);
    const { api } = loadMenuFns({
      _inTab: true,
      document: {
        querySelector() {
          return buttons;
        },
        documentElement: { clientWidth: 900 },
      },
    });

    expect(api.dismissCollapsedSideMenu()).toBe(true);
    expect(buttons.classes.has("menuDismissed")).toBe(true);

    open.hover = false;
    expect(api.dismissCollapsedSideMenu()).toBe(false);

    api.releaseCollapsedSideMenu();
    expect(buttons.classes.has("menuDismissed")).toBe(false);
  });

  it("does not dismiss the popup menu, and drops a stuck overlay when the tab is wide", () => {
    const buttons = fakeButtons({ hover: true });
    buttons.classList.add("menuDismissed");
    buttons.classList.add("fakeHover");
    const sandbox = loadMenuFns({
      _inTab: false,
      window: { innerWidth: 800 },
      document: {
        querySelector() {
          return buttons;
        },
        documentElement: { clientWidth: 800 },
      },
    });

    expect(sandbox.api.dismissCollapsedSideMenu()).toBe(false);
    expect(buttons.classes.has("menuDismissed")).toBe(true);

    sandbox._inTab = true;
    sandbox.window.innerWidth = 1280;
    sandbox.api.releaseCollapsedSideMenu();
    expect(buttons.classes.has("menuDismissed")).toBe(false);
    expect(buttons.classes.has("fakeHover")).toBe(false);
  });

  it("uses one collapsed rail for the popup and for a tab under 1040px", () => {
    const less = fs.readFileSync("styles/popup.less", "utf8");
    expect(less).toContain("@media screen and (max-width: 1039px)");
    expect(less).toContain("@media screen and (min-width: 1040px)");
    expect(less).toContain("menuDismissed");
    expect(less).toContain("body:not(.inTab)");
    expect(less).toContain(".collapsedSideMenu()");
  });
});
