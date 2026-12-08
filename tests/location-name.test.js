import { beforeEach, describe, expect, it } from "vitest";
import { loadExtensionScripts } from "./load-scripts.js";

const calls = [];
let failWith = null;
const stored = {};

function fetch(_url) {
  const url = String(_url);
  calls.push(url);
  if (failWith) {
    return Promise.resolve({
      ok: true,
      json: async () => failWith,
    });
  }
  const language = new URL(url).searchParams.get("language");
  const city = language === "fr" ? "Tokyo, Japon" : language === "ja" ? "東京" : "Tokyo";
  return Promise.resolve({
    ok: true,
    json: async () => ({
      status: "OK",
      results: [{ types: ["locality", "political"], formatted_address: city }],
    }),
  });
}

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
  fetch,
  browser,
  navigator: { userAgent: "vitest" },
});

function resetPlace() {
  calls.length = 0;
  failWith = null;
  for (const key of Object.keys(stored)) {
    delete stored[key];
  }
  context.clearLocationNameCache();
  context._locationNameCacheSeeded = false;
  context.common.languageCode = "en";
  context.common.locationLat = 35.68;
  context.common.locationLong = 139.69;
  context.common.locationName = "Tokyo";
  context.common.locationNameKnown = true;
  context.seedLocationNameCacheFromStorage();
}

describe("location name on language change", () => {
  beforeEach(resetPlace);

  it("fetches the new language once and reuses it when switching back", async () => {
    context.common.languageCode = "fr";
    const toFrench = await context.refetchLocationNameForLanguageAsync("en");
    expect(toFrench).toMatchObject({ refreshed: true, city: "Tokyo, Japon" });
    expect(context.common.locationName).toBe("Tokyo, Japon");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("language=fr");
    expect(calls[0]).toContain("35.68,139.69");

    context.common.languageCode = "en";
    const backToEnglish = await context.refetchLocationNameForLanguageAsync("fr");
    expect(backToEnglish).toMatchObject({ refreshed: true, cached: true, city: "Tokyo" });
    expect(calls).toHaveLength(1);
    expect(context.common.locationName).toBe("Tokyo");

    // Storage keeps the current language's name only, not the per-language map.
    expect(stored.locationName).toBe("Tokyo");
    expect(stored.locationName).not.toContain("Tokyo, Japon");
    const persisted = Object.values(stored).map(String).join("\n");
    expect(persisted).not.toContain('"fr"');
  });

  it("does not fetch when the language or the coordinates are missing", async () => {
    await context.refetchLocationNameForLanguageAsync("en");
    context.common.locationLat = 0;
    context.common.locationLong = 0;
    context.common.languageCode = "fr";
    await context.refetchLocationNameForLanguageAsync("en");
    expect(calls).toHaveLength(0);
    expect(context.common.locationName).toBe("Tokyo");
  });

  it("keeps the current name when the lookup fails", async () => {
    failWith = { error_message: "over quota", status: "OVER_QUERY_LIMIT", results: [] };
    context.common.languageCode = "ja";
    const result = await context.refetchLocationNameForLanguageAsync("en");
    expect(result).toMatchObject({ refreshed: false, kept: "Tokyo" });
    expect(context.common.locationName).toBe("Tokyo");
    expect(context.common.locationName).not.toBe("Error");
    expect(context.common.locationName).not.toBe("Unknown");
    expect(calls).toHaveLength(1);

    failWith = null;
    context.common.languageCode = "ja";
    const retried = await context.refetchLocationNameForLanguageAsync("en");
    expect(retried.city).toBe("東京");
    expect(calls).toHaveLength(2);
  });

  it("forgets cached names when the location changes", async () => {
    context.common.languageCode = "fr";
    await context.refetchLocationNameForLanguageAsync("en");
    expect(calls).toHaveLength(1);

    context.clearLocationNameCache();
    context.common.languageCode = "fr";
    const again = await context.refetchLocationNameForLanguageAsync("en");
    expect(again.cached).toBeUndefined();
    expect(calls).toHaveLength(2);
    expect(calls[1]).toContain("language=fr");
  });
});
