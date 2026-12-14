/* Civil dates in this extension are wall-clock Dates: their local
   year, month, day, and time are the clock at the saved place.
   Sunset and sunrise stay absolute instants and are shown in that place's zone.
   The computer's time zone is not the place's time zone. */

function browserTimeZone() {
  try {
    var tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) {
      return tz;
    }
  } catch (error) {
    // Intl can be missing in a very old runtime. UTC still yields a civil day.
  }
  return "UTC";
}

function isValidTimeZone(timeZone) {
  if (!timeZone || typeof timeZone !== "string") {
    return false;
  }
  try {
    Intl.DateTimeFormat("en-US", { timeZone: timeZone }).format(0);
    return true;
  } catch (error) {
    return false;
  }
}

function coordKey(lat, lng) {
  if (!isFinite(lat) || !isFinite(lng)) {
    return "";
  }
  return lat + "," + lng;
}

// Offline lookup. Returns null when the library is missing or the name is not
// one this runtime can format.
function timeZoneFromCoords(lat, lng) {
  if (typeof tzlookup !== "function") {
    return null;
  }
  try {
    var tz = tzlookup(+lat, +lng);
    return isValidTimeZone(tz) ? tz : null;
  } catch (error) {
    return null;
  }
}

// Pick the zone for the coordinates currently on `common`, and remember which
// coordinates that answer belongs to. Existing installs have no stored zone.
function assignLocationTimeZone() {
  var previous = typeof common !== "undefined" && common ? common.locationTimeZone : "";
  var tz = null;
  var key = "";
  if (typeof common !== "undefined" && common) {
    var latitude = +common.locationLat;
    var longitude = +common.locationLong;
    key = coordKey(latitude, longitude);
    var placed = common.locationKnown !== false && key !== "" && !(latitude === 0 && longitude === 0);
    if (placed) {
      tz = timeZoneFromCoords(latitude, longitude);
    }
  }
  if (!isValidTimeZone(tz)) {
    tz = browserTimeZone();
  }
  if (typeof common !== "undefined" && common) {
    common.locationTimeZone = tz;
    common.locationTimeZoneFor = key;
    if (previous !== tz && typeof _knownDateInfos !== "undefined") {
      _knownDateInfos = {};
    }
  }
  return tz;
}

function locationTimeZone() {
  if (typeof common === "undefined" || !common) {
    return browserTimeZone();
  }
  var key = coordKey(+common.locationLat, +common.locationLong);
  if (isValidTimeZone(common.locationTimeZone) && common.locationTimeZoneFor === key) {
    return common.locationTimeZone;
  }
  return assignLocationTimeZone();
}

var _zoneFormatters = {};

function zoneFormatter(timeZone) {
  var fmt = _zoneFormatters[timeZone];
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    _zoneFormatters[timeZone] = fmt;
  }
  return fmt;
}

function zonedParts(date, timeZone) {
  var tz = timeZone || locationTimeZone();
  var parts = zoneFormatter(tz).formatToParts(date);
  var map = {};
  for (var i = 0; i < parts.length; i++) {
    if (parts[i].type !== "literal") {
      map[parts[i].type] = parts[i].value;
    }
  }
  var hour = +map.hour;
  if (hour === 24) {
    hour = 0;
  }
  var year = +map.year;
  var month = +map.month;
  var day = +map.day;
  return {
    year: year,
    month: month,
    day: day,
    hour: hour,
    minute: +map.minute,
    second: +map.second,
    weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay(),
  };
}

// Minutes east of UTC. Positive for Asia, negative for the Americas.
function zoneOffsetMinutes(instant, timeZone) {
  var p = zonedParts(instant, timeZone);
  var asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUTC - instant.getTime()) / 60000);
}

// Absolute instant of a clock reading in a zone. Overflowing day or hour rolls over.
function zonedTime(year, monthIndex, day, hour, minute, second, timeZone) {
  var tz = timeZone || locationTimeZone();
  var norm = new Date(Date.UTC(year, monthIndex, day || 1, hour || 0, minute || 0, second || 0));
  var y = norm.getUTCFullYear();
  var m = norm.getUTCMonth();
  var d = norm.getUTCDate();
  var h = norm.getUTCHours();
  var min = norm.getUTCMinutes();
  var s = norm.getUTCSeconds();
  var utcGuess = new Date(Date.UTC(y, m, d, h, min, s));
  var offset = zoneOffsetMinutes(utcGuess, tz);
  var instant = new Date(utcGuess.getTime() - offset * 60000);
  var offset2 = zoneOffsetMinutes(instant, tz);
  if (offset2 !== offset) {
    instant = new Date(utcGuess.getTime() - offset2 * 60000);
  }
  return instant;
}

function wallFromInstant(date, timeZone) {
  var p = zonedParts(date, timeZone || locationTimeZone());
  return new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

function nowInLocation() {
  return wallFromInstant(new Date(), locationTimeZone());
}

// Wall-clock Date -> the absolute instant of that clock reading at the place.
function instantFromWall(date, timeZone) {
  return zonedTime(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    timeZone || locationTimeZone()
  );
}

// Alberta (2026-06-18, clocks from 2026-11-01) and British Columbia
// (2026-03-09, clocks from 2026-11-01) stopped seasonal clock changes and
// kept the former daylight offset. tzdata 2026b/2026c records that. A browser
// whose ICU data is older still springs forward, so January and summer
// offsets disagree and a "standard time" holy day is shown an hour late.
// From the day the clocks stop changing, treat these zones as on civil time
// all year. Before that day, summer really was daylight time.
// Trade-off: this list does not track a later law that brings clock changes
// back, and it does not override dates when the clocks were still changing.
var _noClockChangeAfter = {
  "America/Edmonton": { y: 2026, m: 10, d: 1 },
  "America/Vancouver": { y: 2026, m: 10, d: 1 },
};

function clocksNoLongerChange(timeZone, wallDate) {
  var rule = _noClockChangeAfter[timeZone];
  if (!rule || !wallDate || typeof wallDate.getFullYear !== "function") {
    return false;
  }
  var y = wallDate.getFullYear();
  var m = wallDate.getMonth();
  var day = wallDate.getDate();
  if (y !== rule.y) {
    return y > rule.y;
  }
  if (m !== rule.m) {
    return m > rule.m;
  }
  return day >= rule.d;
}

// standardOffset and dateOffset are the zone's UTC offsets in minutes.
// A mismatch is the seasonal clock change. Zones that have abolished that
// change are not on daylight time after the cutoff, even if a stale offset
// pair still differs.
function daylightTimeInEffect(wallDate, timeZone, standardOffset, dateOffset) {
  if (clocksNoLongerChange(timeZone, wallDate)) {
    return false;
  }
  return standardOffset !== dateOffset;
}

function sameLocationDay(a, b, timeZone) {
  var tz = timeZone || locationTimeZone();
  var pa = zonedParts(a, tz);
  var pb = zonedParts(b, tz);
  return pa.year === pb.year && pa.month === pb.month && pa.day === pb.day;
}

// Clock time on a civil day, pushed to the next civil day when it is still before sunset.
function meetingInstant(civilDay, hour, minute, sunsetInstant) {
  var tz = locationTimeZone();
  var y = civilDay.getFullYear();
  var m = civilDay.getMonth();
  var d = civilDay.getDate();
  var instant = zonedTime(y, m, d, hour, minute || 0, 0, tz);
  var sunsetOk = sunsetInstant && typeof sunsetInstant.getTime === "function" && !isNaN(sunsetInstant.getTime());
  if (!(sunsetOk && sunsetInstant.getTime() < instant.getTime())) {
    instant = zonedTime(y, m, d + 1, hour, minute || 0, 0, tz);
  }
  return instant;
}

// About two hours after sunset, rounded down to the previous half hour.
function twoHoursAfterSunset(sunsetInstant) {
  var tz = locationTimeZone();
  var p = zonedParts(sunsetInstant, tz);
  var minute = p.minute > 30 ? 30 : 0;
  return zonedTime(p.year, p.month - 1, p.day, p.hour + 2, minute, 0, tz);
}

// rawTime is "1930", "1200S" (standard time), or "SS2" (two hours after sunset).
function eventStartInstant(fragDay, rawTime, sunsetInstant) {
  if (rawTime === "SS2") {
    if (!sunsetInstant || typeof sunsetInstant.getTime !== "function" || isNaN(sunsetInstant.getTime())) {
      return new Date(NaN);
    }
    return twoHoursAfterSunset(sunsetInstant);
  }
  var time = String(rawTime);
  var adjust = 0;
  if (time.slice(-1) === "S") {
    adjust = typeof inStandardTime === "function" && !inStandardTime(fragDay) ? 1 : 0;
    time = time.slice(0, 4);
  }
  var hour = +time.slice(0, 2) + adjust;
  var minute = +time.slice(-2);
  return meetingInstant(fragDay, hour, minute, sunsetInstant);
}
