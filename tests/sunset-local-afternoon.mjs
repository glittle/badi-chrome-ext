// Run with TZ set to the city's zone. Asserts that local midnight and local
// noon of the same civil day share one sunset, on that afternoon.
import { loadExtensionScripts } from "./load-scripts.js";

const place = JSON.parse(process.argv[2]);
const context = loadExtensionScripts(
  ["public/third-party/tz-lookup.js", "public/location-time.js", "public/suncalc.js"],
  { common: { locationKnown: true, locationLat: place.lat, locationLong: place.lng } },
);

function parts(date) {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: place.tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);
  const map = Object.fromEntries(formatted.filter((p) => p.type !== "literal").map((p) => [p.type, p.value]));
  let hour = Number(map.hour);
  if (hour === 24) hour = 0;
  return { year: Number(map.year), month: Number(map.month), day: Number(map.day), hour };
}

const failures = [];
for (const [year, month, day] of place.days) {
  const noon = new Date(year, month - 1, day, 12, 0, 0);
  const midnight = new Date(year, month - 1, day, 0, 0, 0);
  const fromNoon = context.sunCalculator.getTimes(noon, place.lat, place.lng).sunset;
  const fromMidnight = context.sunCalculator.getTimes(midnight, place.lat, place.lng).sunset;
  if (Math.abs(fromNoon.getTime() - fromMidnight.getTime()) >= 60 * 1000) {
    failures.push(`${place.tz} ${year}-${month}-${day}: midnight and noon disagree`);
  }
  const wall = parts(fromNoon);
  if (wall.year !== year || wall.month !== month || wall.day !== day || wall.hour < 15 || wall.hour > 20) {
    failures.push(`${place.tz} ${year}-${month}-${day}: sunset ${JSON.stringify(wall)}`);
  }
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
