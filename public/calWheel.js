// Hub of the 19 petals, in #wheelHolder pixels. Slice transform-origin is
// 39px 335px and each slice sits at left 300px, so the shared centre is
// (339, 335). The wheel must rotate around that same point or Show Pointer
// shifts the disc when the current day swings to the top.
const WHEEL_HUB_X = 339;
const WHEEL_HUB_Y = 335;
const WHEEL_SLICE_DEG = 360 / 19;
// Slices rotate around x=39px, but the petal and its number are drawn on the
// SVG midline (half of 65pt). That 4.33px shift means the visual centre of a
// slice is clockwise of the rotation ray, by an angle that shrinks with radius.
const WHEEL_SLICE_WIDTH_PX = 65 * (96 / 72);
const WHEEL_CENTERLINE_OFFSET_PX = WHEEL_SLICE_WIDTH_PX / 2 - 39;
const WHEEL_INNER_R = 86;
const WHEEL_NUMBER_R = 112;
const WHEEL_NAME_R = 172;
const WHEEL_OUTER_R = 317;
// Halfway along the petal, from the inner curve to the outer tip.
const WHEEL_SLICE_MID_R = (WHEEL_INNER_R + WHEEL_OUTER_R) / 2;
const CLOCK_MONTH_PILL_H = 18;
const CLOCK_DAY_PILL_H = 16;
const CLOCK_YEAR_PILL_H = 16;
const CLOCK_DAY_HAND_W = 8 / 3;
const CLOCK_MONTH_HAND_W = 6;
const CLOCK_HAND_OVERHANG = 7;

function wheelSliceCenterDeg(sliceNum) {
  return (sliceNum - 1) * WHEEL_SLICE_DEG;
}

function wheelSliceVisualDeg(sliceNum, radius) {
  const along = Math.sqrt(Math.max(radius * radius - WHEEL_CENTERLINE_OFFSET_PX * WHEEL_CENTERLINE_OFFSET_PX, 0));
  return wheelSliceCenterDeg(sliceNum) + (Math.atan2(WHEEL_CENTERLINE_OFFSET_PX, along) * 180) / Math.PI;
}

function wheelSweepFraction(progress01) {
  const t = Math.min(1, Math.max(0, progress01));
  return 0.1 + t * 0.8;
}

function wheelMonthSweepFraction(bDay) {
  if (bDay < 1) return 0.1;
  if (bDay > 19) return 0.9;
  return wheelSweepFraction((bDay - 1) / 18);
}

function wheelSweepDeg(sliceNum, fraction, radius) {
  const start = wheelSliceVisualDeg(sliceNum, radius) - WHEEL_SLICE_DEG / 2;
  return start + fraction * WHEEL_SLICE_DEG;
}

function wheelPolar(radius, deg) {
  const rad = (deg * Math.PI) / 180;
  return {
    x: WHEEL_HUB_X + radius * Math.sin(rad),
    y: WHEEL_HUB_Y - radius * Math.cos(rad),
  };
}

function wheelClockRadii(yearSlice, unitySlice) {
  // Half a pill-height inside the inner curve, so the Month pill sits clear of the petal.
  const monthR = WHEEL_INNER_R - CLOCK_MONTH_PILL_H;
  // One pill-height inward from 150 still covered the month name, so the Day
  // pill sits farther in, between the slice number and that name.
  const dayR = 126;
  const outerR = WHEEL_OUTER_R - 38;
  const same = yearSlice === unitySlice;
  return {
    monthR,
    dayR,
    yearR: same ? outerR - 28 : outerR,
    unityR: outerR,
  };
}

function wheelDayProgress(di, nowDi, nowMs) {
  if (!di || !nowDi || di.bYear !== nowDi.bYear || di.bMonth !== nowDi.bMonth || di.bDay !== nowDi.bDay) {
    return 0.5;
  }
  const startMs = di.frag1SunTimes.sunset.getTime();
  const endMs = di.frag2SunTimes.sunset.getTime();
  if (!(endMs > startMs)) {
    return 0.5;
  }
  return Math.min(1, Math.max(0, (nowMs - startMs) / (endMs - startMs)));
}

function wheelEscapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function wheelPillWidth(label) {
  return Math.max(46, String(label).length * 7.2 + 16);
}

function wheelPillMarkup(opts) {
  const width = wheelPillWidth(opts.label);
  const height = opts.height;
  // Position on the petal centreline, but rotate with the slice so the pill
  // stays perpendicular to that centreline. The hub-to-pill ray is a few
  // degrees off the centreline, and using it tilts the pill.
  const tangent = opts.tangentDeg;
  const flip = tangent > 90 && tangent <= 270 ? 180 : 0;
  const pos = wheelPolar(opts.radius, opts.deg);
  return (
    `<g class="clockPill ${opts.kind}" transform="translate(${pos.x} ${pos.y}) rotate(${tangent})">` +
    `<rect x="${-width / 2}" y="${-height / 2}" width="${width}" height="${height}" rx="${height / 2}" ry="${height / 2}" />` +
    `<text transform="rotate(${flip})" text-anchor="middle" dominant-baseline="central">${wheelEscapeXml(opts.label)}</text>` +
    `</g>`
  );
}

function wheelHandMarkup(kind, deg, radius, width) {
  const rad = (deg * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  const px = Math.cos(rad);
  const py = Math.sin(rad);
  const half = width / 2;
  const pointLen = Math.max(7, width * 1.6);
  const base = wheelPolar(Math.max(radius - pointLen, 0), deg);
  const tip = wheelPolar(radius, deg);
  const pts = [
    [WHEEL_HUB_X + px * half, WHEEL_HUB_Y + py * half],
    [base.x + px * half, base.y + py * half],
    [tip.x, tip.y],
    [base.x - px * half, base.y - py * half],
    [WHEEL_HUB_X - px * half, WHEEL_HUB_Y - py * half],
  ];
  return `<polygon class="clockHand ${kind}" points="${pts.map((p) => p[0] + "," + p[1]).join(" ")}" />`;
}

function wheelHandTipR(pillR, pillH) {
  return pillR + pillH / 2 + CLOCK_HAND_OVERHANG;
}

const wheelClockMath = {
  hubX: WHEEL_HUB_X,
  hubY: WHEEL_HUB_Y,
  sliceDeg: WHEEL_SLICE_DEG,
  innerR: WHEEL_INNER_R,
  sliceCenterDeg: wheelSliceCenterDeg,
  sliceVisualDeg: wheelSliceVisualDeg,
  sliceMidR: WHEEL_SLICE_MID_R,
  monthHandW: CLOCK_MONTH_HAND_W,
  dayHandW: CLOCK_DAY_HAND_W,
  handTipR: wheelHandTipR,
  centerlineOffsetPx: WHEEL_CENTERLINE_OFFSET_PX,
  sweepFraction: wheelSweepFraction,
  monthSweepFraction: wheelMonthSweepFraction,
  sweepDeg: wheelSweepDeg,
  polar: wheelPolar,
  clockRadii: wheelClockRadii,
  dayProgress: wheelDayProgress,
};

const CalWheel = () => {
  let _yearShown = null;
  let _lastAngle = null;
  let _rotateTimeout = null;
  let _rotating = null;
  let _clockTimer = null;

  // this page replicates a common format
  // don't know where the original is from
  // not rotating text of Month names as done in the original

  const angle1 = 18.94736842105263;

  function isClockMode() {
    return !!dom("#cbClockMode").prop("checked");
  }

  function isShowPointer() {
    return !!dom("#cbShowPointer").prop("checked") && !isClockMode();
  }

  function stopClockTimer() {
    clearTimeout(_clockTimer);
    _clockTimer = null;
  }

  function scheduleClockTimer() {
    stopClockTimer();
    _clockTimer = setTimeout(() => {
      if (isClockMode() && typeof _di !== "undefined" && _di) {
        showCalendar(_di);
      }
    }, 30 * 1000);
  }

  function currentNowDi() {
    const now = typeof nowInLocation === "function" ? nowInLocation() : new Date();
    return getDateInfo(now);
  }

  function renderClock(di) {
    const svg = dom("#wheelClock");
    const page = dom("#pageCalWheel");
    page.addClass("clockMode");
    svg.show();
    dom("#wheelYearHolder").hide();
    dom("#clockYearCorner").html(getMessage("yearWithEra", di)).show();
    dom("#pointerToday").hide();

    const radii = wheelClockRadii(di.bYearInVahid, di.bVahid);
    const monthLabel = getMessage("Month");
    const dayLabel = getMessage("pick_pageDay");
    const yearLabel = getMessage("clockPillYear", null, "Year");
    const unityLabel = getMessage("VahidLocal");

    const parts = [];
    const monthOk = di.bMonth >= 1 && di.bMonth <= 19;
    const dayOk = di.bDay >= 1 && di.bDay <= 19;
    const yearOk = di.bYearInVahid >= 1 && di.bYearInVahid <= 19;
    const unityOk = di.bVahid >= 1 && di.bVahid <= 19;

    if (monthOk) {
      // Aim the month hand as if it continued to halfway through the petal,
      // then apply the same 10%–90% sweep at that radius.
      const monthDeg = wheelSweepDeg(di.bMonth, wheelMonthSweepFraction(di.bDay), WHEEL_SLICE_MID_R);
      parts.push(wheelHandMarkup("month", monthDeg, wheelHandTipR(radii.monthR, CLOCK_MONTH_PILL_H), CLOCK_MONTH_HAND_W));
    }
    if (dayOk) {
      const nowDi = currentNowDi();
      const progress = wheelDayProgress(di, nowDi, Date.now());
      const dayDeg = wheelSweepDeg(di.bDay, wheelSweepFraction(progress), radii.dayR);
      parts.push(wheelHandMarkup("day", dayDeg, wheelHandTipR(radii.dayR, CLOCK_DAY_PILL_H), CLOCK_DAY_HAND_W));
    }

    parts.push(`<circle class="clockNub" cx="${WHEEL_HUB_X}" cy="${WHEEL_HUB_Y}" r="7" />`);

    if (monthOk) {
      parts.push(
        wheelPillMarkup({
          kind: "month",
          label: monthLabel,
          deg: wheelSliceVisualDeg(di.bMonth, radii.monthR),
          tangentDeg: wheelSliceCenterDeg(di.bMonth),
          radius: radii.monthR,
          height: CLOCK_MONTH_PILL_H,
        })
      );
    }
    if (dayOk) {
      parts.push(
        wheelPillMarkup({
          kind: "day",
          label: dayLabel,
          deg: wheelSliceVisualDeg(di.bDay, radii.dayR),
          tangentDeg: wheelSliceCenterDeg(di.bDay),
          radius: radii.dayR,
          height: CLOCK_DAY_PILL_H,
        })
      );
    }
    if (yearOk) {
      parts.push(
        wheelPillMarkup({
          kind: "year",
          label: yearLabel,
          deg: wheelSliceVisualDeg(di.bYearInVahid, radii.yearR),
          tangentDeg: wheelSliceCenterDeg(di.bYearInVahid),
          radius: radii.yearR,
          height: CLOCK_YEAR_PILL_H,
        })
      );
    }
    if (unityOk) {
      parts.push(
        wheelPillMarkup({
          kind: "unity",
          label: unityLabel,
          deg: wheelSliceVisualDeg(di.bVahid, radii.unityR),
          tangentDeg: wheelSliceCenterDeg(di.bVahid),
          radius: radii.unityR,
          height: CLOCK_YEAR_PILL_H,
        })
      );
    }

    svg.html(parts.join(""));
    scheduleClockTimer();
  }

  function hideClock() {
    stopClockTimer();
    dom("#pageCalWheel").removeClass("clockMode");
    dom("#wheelClock").hide().html("");
    dom("#clockYearCorner").hide();
    dom("#wheelYearHolder").show();
  }

  function showCalendar(newDi) {
    const clockMode = isClockMode();
    const showPointer = isShowPointer();
    const sameYear = newDi.bYear === _yearShown;
    const di = newDi;
    _yearShown = newDi.bYear;

    const wheel = dom("#wheel");

    if (!sameYear) {
      dom("#wheelYear").html(getMessage("yearWithEra", di));

      wheel.find(".slice").remove();

      const template = dom("#templateSlice")[0].outerHTML;

      for (let i = 0; i < 19; i++) {
        const slice = dom(template);
        const bm = i + 1;
        const angle = i * angle1;
        const css = {
          transform: `rotate(${angle}deg)`,
          transformOrigin: "39px 335px",
        };

        const inner = slice.find(".innerSlice");
        slice.removeAttr("id");
        slice.css(css);

        inner.attr("id", `slice${bm}`);

        slice.find(".monthNum").html(bm);
        slice.find(".monthNameAr").html(forSvg(bMonthNamePri[bm]));
        slice.find(".monthName").html(forSvg(bMonthNameSec[bm]));

        const gd = _holyDaysEngine.getGDate(di.bYear, bm, 1, false);

        slice.find(".firstDayG").html(forSvg(`${gMonthShort[gd.getMonth()]} ${gd.getDate()}`));
        slice.find(".firstDayWk").html(forSvg(gWeekdayShort[gd.getDay()]));
        slice.find(".firstDayYr").html(gd.getFullYear());

        wheel.append(slice);
      }
    } else {
      dom("#wheelYear").html(getMessage("yearWithEra", di));
    }

    if (clockMode) {
      _lastAngle = null;
      wheel.css({ transform: "rotate(0deg)" });
      wheel.removeClass("rotating");
      renderClock(di);
      return;
    }

    hideClock();
    dom("#pointerToday").toggle(showPointer);

    let offsetAngle = 0;
    if (showPointer) {
      dom("#wheelDay").html(forSvg("{bDay} {^bMonthNamePri}".filledWith(di)));

      let dayOfYear = (di.bMonth - 1) * 19 + di.bDay - 1;
      if (di.bMonth === 0) {
        dayOfYear = 18 * 19;
      } else if (di.bMonth === 19) {
        // dayOfYear -= 4;// don't need to be precise here
      }
      const pctOfYear = dayOfYear / 361;

      // biome-ignore lint/suspicious/noApproximativeNumericConstant: <explanation>
      const magicAdjustment = 0.434;

      offsetAngle = 90 - 360 * pctOfYear + magicAdjustment * angle1;

      let s = dom("style#specialStyle");
      if (s.length === 0) {
        const style = document.createElement("style");
        style.id = "specialStyle";
        dom("head").append(style);
        s = dom("style#specialStyle");
      }

      if (_lastAngle === null) {
        _lastAngle = offsetAngle;
      }

      const keyframes = `@-webkit-keyframes spinner {from {-webkit-transform:rotateZ(${_lastAngle}deg)}  to {-webkit-transform:rotateZ(${offsetAngle}deg)}}`;

      wheel.css({ transform: "rotate({0}deg)".filledWith(_lastAngle) });
      wheel.removeClass("rotating");

      s.html(keyframes);

      clearTimeout(_rotateTimeout);
      _rotateTimeout = setTimeout(() => {
        wheel.addClass("rotating");
        _lastAngle = offsetAngle;
      }, 0);
    } else {
      _lastAngle = null;
      wheel.css({ transform: "rotate(0deg)" });
      wheel.removeClass("rotating");
    }
  }

  function forSvg(s) {
    return s.replace("<u>", "<tspan class=u>").replace("</u>", "</tspan>");
  }

  function gotoYear(year) {
    const year2 = year || 173;
    const gDate = _holyDaysEngine.getGDate(+year2, 1, 1, true);
    setFocusTime(gDate);
    refreshDateInfo();
    showInfo();
  }

  function rotateYear(year, speed) {
    const year2 = year || 173;
    const speed2 = speed || 100;
    const gDate = _holyDaysEngine.getGDate(+year2, 1, 1, true);

    dom("#cbClockMode").prop("checked", false);
    dom("#cbShowPointer").prop("checked", true);
    dom("#askShowPointer").hide();

    const show = () => {
      const di = getDateInfo(gDate);
      if (di.bYear !== year2) {
        return;
      }

      showCalendar(di);
      gDate.setDate(gDate.getDate() + 1);
      _rotating = setTimeout(show, speed2);
    };
    show();
  }

  return {
    showCalendar: showCalendar,
    gotoYear: gotoYear,
    rotateYear: rotateYear,
    resetPageForLanguageChange: () => {
      _yearShown = -1;
    },
    stopRotation: () => {
      clearTimeout(_rotating);
      stopClockTimer();
    },
  };
};
