import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const places = [
  { name: "Tokyo", lat: 35.68, lng: 139.69, tz: "Asia/Tokyo" },
  { name: "Haifa", lat: 32.82, lng: 34.99, tz: "Asia/Jerusalem" },
  { name: "Calgary", lat: 51.05, lng: -114.07, tz: "America/Edmonton" },
  { name: "Honolulu", lat: 21.31, lng: -157.86, tz: "Pacific/Honolulu" },
];

const otherZones = ["Europe/London", "America/Edmonton"];
const haifaZones = ["Europe/London", "America/Edmonton", "Pacific/Honolulu", "Asia/Tokyo", "Pacific/Auckland", "UTC"];

function run(place, tz, mode) {
  const runResult = spawnSync(process.execPath, ["tests/zone-mismatch-check.mjs", JSON.stringify({ ...place, mode })], {
    cwd: process.cwd(),
    env: { ...process.env, TZ: tz },
    encoding: "utf8",
  });
  return runResult;
}

describe("location time zone", () => {
  it("keeps Holy Days for BE 180-183 when the computer zone is not the place", () => {
    for (const place of places) {
      const matched = run(place, place.tz, "holydays");
      expect(matched.status, matched.stderr || matched.stdout).toBe(0);
      const expected = JSON.parse(matched.stdout);
      expect(expected.length).toBeGreaterThan(20);

      for (const tz of otherZones) {
        const mismatched = run(place, tz, "holydays");
        expect(mismatched.status, `${place.name} @ ${tz}\n${mismatched.stderr || mismatched.stdout}`).toBe(0);
        expect(JSON.parse(mismatched.stdout), `${place.name} @ ${tz}`).toEqual(expected);
      }
    }
  });

  it("passes the Haifa date checks in zones other than Israel", () => {
    const haifa = places[1];
    for (const tz of haifaZones) {
      const result = run(haifa, tz, "haifa");
      expect(result.status, `${tz}\n${result.stderr || result.stdout}`).toBe(0);
    }
  });
});
