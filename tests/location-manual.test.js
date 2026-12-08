import { beforeEach, describe, expect, it } from "vitest";
import { loadExtensionScripts } from "./load-scripts.js";

const geoCalls = [];
const stored = {};

const browser = {
  storage: {
    local: {
      set: async (obj) => Object.assign(stored, obj),
      get: async (key) => ({ [key]: stored[key] }),
      remove: async (key) => {
        delete stored[key];
      },
    },
    sync: {
      set: async () => {},
      get: async () => ({}),
      remove: async () => {},
    },
  },
};

const context = loadExtensionScripts(["public/shared.js"], {
  browser,
  navigator: {
    userAgent: "vitest",
    geolocation: {
      getCurrentPosition: (...args) => {
        geoCalls.push(args);
      },
    },
  },
});

function reset() {
  geoCalls.length = 0;
  for (const key of Object.keys(stored)) {
    delete stored[key];
  }
  context.common.locationManual = false;
  context.common.locationLat = 51.05;
  context.common.locationLong = -114.07;
  context.common.locationKnown = true;
  context.common.locationName = "Calgary";
  context.common.locationNameKnown = true;
}

describe("manual location", () => {
  beforeEach(reset);

  it("does not ask the browser for a location while the flag is set", async () => {
    context.common.locationManual = true;
    context.startGettingLocation();
    expect(geoCalls).toHaveLength(0);

    await context.setLocationAsync({ coords: { latitude: 1, longitude: 2 } });
    context.common.locationNameKnown = false;
    await context.noLocationAsync({ code: 1 });
    expect(context.common.locationLat).toBe(51.05);
    expect(context.common.locationLong).toBe(-114.07);
    expect(context.common.locationName).toBe("Calgary");
  });

  it("clears the flag and detects once when refresh is clicked", async () => {
    context.common.locationManual = true;
    await context.putInStorageLocalAsync(context.localStorageKey.locationManual, true);

    await context.refreshLocationFromBrowser();

    expect(context.common.locationManual).toBe(false);
    expect(await context.getFromStorageLocalAsync(context.localStorageKey.locationManual, true)).toBe(false);
    expect(geoCalls).toHaveLength(1);
  });

  it("sets the flag when latitude or longitude is typed", async () => {
    await context.noteManualLocationEdit();

    expect(context.common.locationManual).toBe(true);
    expect(await context.getFromStorageLocalAsync(context.localStorageKey.locationManual, false)).toBe(true);

    context.startGettingLocation();
    expect(geoCalls).toHaveLength(0);
  });
});
