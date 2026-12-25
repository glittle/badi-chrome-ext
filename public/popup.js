// console.log("Popup.js starting");
const _inPopupPage = true;

browser.runtime
  .sendMessage({ action: "Wake Up" })
  .then((response) => {
    // console.log("Woke up service worker:", response.message);
    // console.log(_rawMessages, _cachedMessages);
    // future optimization - load the loaded language info here
  })
  .catch((msg) => console.log("Error waking up service worker:", msg));

let _showingInfo = false;
let _changingBDate = false;
let _currentPageNum = 0;
let _cal1 = null;
let _cal2 = null;
let _cal3 = null;
let _calWheel = null;
let _calGreg = null;
let _pageReminders = null;
let _pageExporter = null;
let _pagePlanner = null;
let _pageCustom = null;
let _enableSampleKeys = true;
let _enableDayKeysLR = true;
let _enableDayKeysUD = true;
let _upDownKeyDelta = null;
let _pageHitTimeout = null;
let _initialStartupDone = false;
let _loadingNum = 0;
// let _lastLoadingTime = null;
// let _lastLoadingComment = null;
const _pageIdList = [];

// Open labels are about 190px. Month grids need about 750px beside them, and
// the tab card adds margin and padding. 1040px still fits the open rail;
// 900px does not, so the rail collapses to the popup overlay.
const SIDE_MENU_COLLAPSE_BELOW = 1040;

function sideMenuShouldCollapse(inTab, viewportWidth) {
  return !inTab || viewportWidth < SIDE_MENU_COLLAPSE_BELOW;
}

function sideMenuViewportWidth() {
  return window.innerWidth || document.documentElement.clientWidth || 0;
}

function sideMenuButtons() {
  return document.querySelector(".selectPages .buttons");
}

// Narrow full tab only. The popup keeps its hover-open labels.
function dismissCollapsedSideMenu() {
  if (!_inTab || !sideMenuShouldCollapse(true, sideMenuViewportWidth())) {
    return false;
  }
  const buttons = sideMenuButtons();
  if (!buttons) {
    return false;
  }
  const open = buttons.matches(":hover") || buttons.classList.contains("fakeHover");
  if (!open) {
    return false;
  }
  buttons.classList.add("menuDismissed");
  buttons.classList.remove("fakeHover");
  return true;
}

function releaseCollapsedSideMenu() {
  const buttons = sideMenuButtons();
  if (!buttons) {
    return;
  }
  buttons.classList.remove("menuDismissed");
  if (!sideMenuShouldCollapse(_inTab, sideMenuViewportWidth())) {
    buttons.classList.remove("fakeHover");
  }
}

function watchSideMenuViewport() {
  if (watchSideMenuViewport.started || !window.matchMedia) {
    return;
  }
  watchSideMenuViewport.started = true;
  const query = window.matchMedia(`(max-width: ${SIDE_MENU_COLLAPSE_BELOW - 1}px)`);
  const onChange = () => releaseCollapsedSideMenu();
  if (query.addEventListener) {
    query.addEventListener("change", onChange);
  } else if (query.addListener) {
    query.addListener(onChange);
  }
}

const _remindersEnabled = true; // browserHostType === browserType.Chrome;

browser.tabs.getCurrent().then((tab) => {
  // console.log("Current tab:", tab);
  if (tab) {
    _inTab = true;
    dom("body").addClass("inTab");
    watchSideMenuViewport();
  }
});

function attachHandlersInPopup() {
  watchSideMenuViewport();
  dom(".selectPages .buttons").on("mouseleave", () => {
    dom(".selectPages .buttons").removeClass("menuDismissed");
  });
  dom("#samples").on("click", "button", copySample);
  dom(".btnChangeDay").on("click", changeDay);
  dom(".btnChangeYear").on("click", changeYear);
  
  // Icon color mode handlers
  dom("input[name='iconColorMode']").on("change", function() {
    const mode = dom(this).val();
    common.iconTextColorMode = mode;
    putInStorageLocalAsync(localStorageKey.iconTextColorMode, mode);
    
    if (mode === "auto") {
      // Update color based on system theme
      updateIconColorBasedOnColorScheme();
      showIcon(); // Refresh the icon
    }
    
    // Update UI
    updateIconColorControls();
  });
  
  // Icon color picker handler
  dom("#iconColorPicker").on("change", function() {
    const color = dom(this).val();
    common.iconTextColor = color;
    putInStorageLocalAsync(localStorageKey.iconTextColor, color);
    showIcon(); // Refresh the icon
  });

  dom(".btnJumpTo").on("click", moveDays);
  dom(".btnJumpToday").on("click", () => {
    changeDay(null, 0);
  });
  dom(".jumpTo").val(common.jumpTo);

  dom(".bDatePickerInputs input, .bYearPicker").on("change paste keydown keypress", changeToBDate);
  dom(".bKullishayPicker, .bVahidPicker, .bYearInVahidPicker").on("change paste keydown keypress", changeInVahid);

  dom("#btnEveOrDay").on("click", toggleEveOrDay);
  dom("#datePicker").on("change", jumpToDate);
  dom("#eventStart").on("change", (ev) => {
    const value = dom(ev.target).val();
    putInStorageSyncAsync(syncStorageKey.eventStart, value);
    common.eventStart = value;
    _lastSpecialDaysYear = 0;
    BuildSpecialDaysTable(_di);
    highlightElements(dom(".eventTime"), 1000);
  });
  dom("#weekStart").on("change", (ev) => {
    const value = normalizeWeekStart(dom(ev.target).val());
    putInStorageSyncAsync(syncStorageKey.weekStart, value);
    common.weekStart = value;
    if (_calGreg && _di) {
      _calGreg.showCalendar(_di);
    }
  });
  dom(".includeThis").on("change, click", SetFiltersForSpecialDaysTable);

  dom(".btnRetry").on("click", () => {
    dom(".setupPlace .place").text(""); //blank the copy on the setup page
    dom(".btnRetry").addClass("active").blur();
    refreshLocationFromBrowser();
  });
  dom("#datePicker").on("keydown", (ev) => {
    ev.stopPropagation();
  });
  dom(".selectPages").on("click", "button", changePage);
  dom(document).on("keydown", keyPressed);
  //dom('#btnOpen').click(function () {
  //  browser.tabs.create({ active: true, url: this.href });
  //});

  function persistWheelModes() {
    const clockOn = !!dom("#cbClockMode").prop("checked");
    const pointerOn = !!dom("#cbShowPointer").prop("checked") && !clockOn;
    if (clockOn) {
      dom("#cbShowPointer").prop("checked", false);
    }
    common.showPointer = pointerOn;
    common.clockMode = clockOn;
    putInStorageSyncAsync(syncStorageKey.showPointer, pointerOn);
    putInStorageSyncAsync(syncStorageKey.clockMode, clockOn);
    _calWheel.showCalendar(_di);
  }

  dom("#cbShowPointer").on("change", (ev) => {
    if (dom(ev.target).prop("checked")) {
      dom("#cbClockMode").prop("checked", false);
    }
    persistWheelModes();
  });
  dom("#cbClockMode").on("change", (ev) => {
    if (dom(ev.target).prop("checked")) {
      dom("#cbShowPointer").prop("checked", false);
    }
    persistWheelModes();
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    // the service worker is also listening for this, so it can update the badge
    // we just refresh the date info and update our display
    // console.log("Alarm triggered in popup:", alarm.name, new Date(alarm.scheduledTime));
    browser.alarms.clear(alarm.name).then((wasCleared) => {
      // console.log("Cleared in popup:", wasCleared);
    });
    refreshDateInfoAndShowAsync();
  });

  dom("#btnOpen").click(openInTab);
  dom("#btnPrint").click(() => {
    window.print();
  });

  dom(".setupPlace")
    .on("paste keydown keypress input", "input", () => {
      noteManualLocationEdit();
      updateLocationAsync(false);
    })
    .on("change", "input", () => {
      noteManualLocationEdit();
      updateLocationAsync(true);
    });

  dom("input:radio[name=language]").click((ev) => {
    common.useArNames = ev.target.value === "Ar";
    ApplyLanguage();
  });

  dom(".langPicker").on("change", langSelectChanged);

  dom("#btnTheme").on("click", () => {
    const order = ["light", "dark", "auto"];
    const current = normalizePopupTheme(common.popupTheme);
    setPopupTheme(order[(order.indexOf(current) + 1) % order.length]);
  });
  dom("input[name=popupTheme]").on("change", (ev) => {
    setPopupTheme(ev.target.value);
  });
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync" || !changes[syncStorageKey.popupTheme]) {
      return;
    }
    const next = changes[syncStorageKey.popupTheme].newValue;
    if (next && next !== common.popupTheme) {
      applyPopupTheme(next);
    }
  });
}

function setPopupTheme(mode) {
  const theme = normalizePopupTheme(mode);
  applyPopupTheme(theme);
  putInStorageSyncAsync(syncStorageKey.popupTheme, theme);
}

function ApplyLanguage() {
  UpdateLanguageBtn();
  putInStorageSyncAsync(syncStorageKey.useArNames, common.useArNames);
  tracker.sendEvent("useArabic", common.useArNames);

  _knownDateInfos = {};
  resetForLanguageChange();
  refreshDateInfoAndShowAsync();

  // find and update some html
  dom("*[data-msg-di]").each((i, el) => {
    localizeHtml(dom(el).parent());
  });
}

let sampleNum = 0;
let showInfoDelay = null;

function showInfo(di) {
  di = di || _di;

  _showingInfo = true;
  clearTimeout(showInfoDelay);

  getUpcoming(di);
  updateSpecial(di);

  // show current page first, then the others
  updatePageContent(_currentPageId, di);

  updateSharedContent(di);

  showInfoDelay = setTimeout(() => {
    _pageIdList.forEach(async (id) => {
      if (id !== _currentPageId) {
        updatePageContent(id, di);
      }
    });
  }, 500);

  dom("#day, #gDay").toggleClass("notToday", _di.stamp !== _initialDiStamp.stamp);

  _showingInfo = false;
}

function resetForLanguageChange() {
  setupLanguageChoice();
  _lastSpecialDaysYear = 0;
  _pageIdList.forEach((id) => {
    resetPageForLanguageChange(id);
  });
}

function updateSpecial(di) {
  dom("#special1").hide();
  dom("#special2").hide();
  if (di.special1) {
    dom("#special1").html(di.special1).show();
    dom("#day").addClass("withSpecial");
    if (di.special2) {
      dom("#special2").html(` - ${di.special2}`).show();
    }
  } else {
    dom("#special1").html("");
    dom("#special2").html("");
    dom("#day").removeClass("withSpecial");
  }
}

function updateSharedContent(di) {
  // debugger;
  dom("#day").html(common.formatTopDay.filledWith(di));
  dom("#sunset").html(di.nearestSunset);
  dom("#gDay").html(getMessage("gTopDayDisplay", di));

  if (!_changingBDate) {
    dom(".bYearPicker").val(di.bYear);
    dom("#bMonthPicker").val(di.bMonth);
    dom("#bDayPicker").val(di.bDay);
    dom(".bKullishayPicker").val(di.bKullishay);
    dom(".bVahidPicker").val(di.bVahid);
    dom(".bYearInVahidPicker").val(di.bYearInVahid);
  }

  const manifest = browser.runtime.getManifest();
  dom("#version").text(getMessage("version", manifest.version));

  //if (_initialStartupDone) {
  //  BuildSpecialDaysTable(di);
  //}

  showLocation();
}

function changePage(ev, delta) {
  if (ev) {
    // The number and the name are spans inside the button. ev.target is
    // that span, which has no data-page, so the click looked dead.
    const btn = dom(ev.currentTarget);
    const id = btn.data("page");
    showPage(id);
  } else {
    const pageButtons = dom(".selectPages button").filter(":visible");
    const lastPageNum = pageButtons.length - 1;
    let num = _currentPageNum;

    switch (delta) {
      case -1:
        if (num > 0) {
          num -= 1;
        } else {
          num = lastPageNum;
        }
        break;
      case 1:
        if (num < lastPageNum) {
          num += 1;
        } else {
          num = 0;
        }
        break;
    }

    showPage(pageButtons.eq(num).data("page"));
  }
}

function showPage(id) {
  id = id || _currentPageId || "pageDay";
  const pages = dom(".page");
  const btns = dom(".selectPages button").filter(":visible");
  const thisPage = pages.filter(`#${id}`);

  pages.css({
    visibility: "hidden",
  }); // reduce flicker?

  const other = ".vahidInputs"; // don't fit on any page... likely need to remove it
  const pageDay = "#gDay, #showUpcoming, .explains, .normal, #show, .iconArea, #special, .popupPrefs";
  const pageEvents = "#yearSelector, .iconArea, #specialDaysTitle";
  const pageCal1 = "#yearSelector, .JumpDays, #show, #gDay, #special";
  const pageCalWheel = "#yearSelector, #show, #gDay, #special, .iconArea";
  const pageCalGreg = "#yearSelector, .JumpDays, #show, #gDay, #special, .iconArea, .monthNav";
  const pageCal2 = "#yearSelector, .JumpDays, #show, #gDay, #special, .iconArea, .monthNav";
  const pageCal3 = "#yearSelector, .JumpDays, #show, #gDay, #special, .iconArea, .monthNav";
  const pageLists = "#gDay, #show, .iconArea, #special";
  const pageFast = "#yearSelector, .iconArea";
  const pageReminders = ".iconArea, #otherPageTitle";
  const pageExporter = "#yearSelector, .iconArea, #otherPageTitle";
  const pagePlanner = ".iconArea, #otherPageTitle";
  const pageCustom = "#yearSelector, .JumpDays, #show, #gDay, .iconArea, #special";
  const pageSetup = "#otherPageTitle, .iconArea";

  dom(
    [
      other,
      pageDay,
      pageEvents,
      pageCal1,
      pageCalWheel,
      pageCalGreg,
      pageCal2,
      pageCal3,
      pageLists,
      pageFast,
      pageReminders,
      pageExporter,
      pagePlanner,
      pageSetup,
    ].join(",")
  ).hide();

  _currentPageId = id;
  btns.each((i, el) => {
    if (dom(el).data("page") === id) {
      _currentPageNum = i;
      return false;
    }
  });

  if (thisPage.data("diStamp") !== _di.stamp) {
    updatePageContent(_currentPageId, _di);
    thisPage.data("diStamp", _di.stamp);
  }

  dom("body").attr("data-pageid", id);
  switch (id) {
    case "pageDay":
      dom(pageDay).show();
      _enableSampleKeys = true;
      _enableDayKeysLR = true;
      _enableDayKeysUD = false;
      break;

    case "pageEvents":
      dom(pageEvents).show();
      _enableSampleKeys = false;
      _enableDayKeysLR = false;
      _enableDayKeysUD = false;
      break;

    case "pageCal1":
      dom(pageCal1).show();
      _enableSampleKeys = false;
      _enableDayKeysLR = true;
      _enableDayKeysUD = true;
      _upDownKeyDelta = () => 19;
      break;

    case "pageCalWheel":
      dom(pageCalWheel).show();
      _enableSampleKeys = false;
      _enableDayKeysLR = true;
      _enableDayKeysUD = false;
      break;

    case "pageCalGreg":
      dom(pageCalGreg).show();
      _enableSampleKeys = false;
      _enableDayKeysLR = true;
      _enableDayKeysUD = true;
      _upDownKeyDelta = () => 7;
      break;

    case "pageCal2":
      dom(pageCal2).show();
      _enableSampleKeys = false;
      _enableDayKeysLR = true;
      _enableDayKeysUD = true;
      _upDownKeyDelta = (direction) => {
        const bDay = _di.bDay;
        const bMonth = _di.bMonth;
        if (bMonth === 0) {
          if (direction === -1) {
            return 6;
          }
          //log_holyDays.daysInAyyamiHa(_di.bYear));
          return _holyDaysEngine.daysInAyyamiHa(_di.bYear) - (bDay > 3 ? 1 + _holyDaysEngine.daysInAyyamiHa(_di.bYear) - bDay : 0);
        }
        switch (direction) {
          case -1: // up
            if (bDay <= 3) {
              if (bMonth === 19) {
                return _holyDaysEngine.daysInAyyamiHa(_di.bYear);
              }
              return 6;
            }
            if (bDay <= 6) {
              return 3;
            }
            if (bDay <= 11) {
              return 4;
            }
            if (bDay <= 12) {
              return 5;
            }
            return 6;

          case 1: // down
            if (bDay <= 3) {
              return 3;
            }
            if (bDay <= 7) {
              return 4;
            }
            if (bDay <= 16) {
              return 6;
            }
            return 19 + (bMonth === 18 ? _holyDaysEngine.daysInAyyamiHa(_di.bYear) : 3) - bDay;
        }
        return 0;
      };
      break;

    case "pageCal3":
      dom(pageCal3).show();
      _enableSampleKeys = false;
      _enableDayKeysLR = true;
      _enableDayKeysUD = true;
      _upDownKeyDelta = (direction) => {
        // let bDay = _di.bDay;
        // let bMonth = _di.bMonth;
        // if (bMonth === 0) {
        //     if (direction === -1) {
        //         return 7;
        //     }
        //     //log_holyDays.daysInAyyamiHa(_di.bYear));
        //     return_holyDays.daysInAyyamiHa(_di.bYear) - (bDay > 3 ? (1 +_holyDaysEngine.daysInAyyamiHa(_di.bYear) - bDay) : 0);
        // }
        switch (direction) {
          case -1: // up
            return 7;

          case 1: // down
            return 7;
        }
        return 0;
      };
      break;

    case "pageLists":
      dom(pageLists).show();
      _enableSampleKeys = false;
      _enableDayKeysLR = true;
      _enableDayKeysUD = false;
      break;

    case "pageFast":
      dom(pageFast).show();
      _enableSampleKeys = false;
      _enableDayKeysLR = false;
      _enableDayKeysUD = false;
      break;

    case "pageReminders":
      dom(pageReminders).show();
      _enableSampleKeys = false;
      _enableDayKeysLR = false;
      _enableDayKeysUD = false;
      break;

    case "pageExporter":
      dom(pageExporter).show();
      _enableSampleKeys = false;
      _enableDayKeysLR = true;
      _enableDayKeysUD = false;
      break;

    case "pagePlanner":
      dom(pagePlanner).show();
      _enableSampleKeys = false;
      _enableDayKeysLR = false;
      _enableDayKeysUD = false;
      break;

    case "pageCustom":
      dom(pageCustom).show();
      _enableSampleKeys = false;
      _enableDayKeysLR = true;
      _enableDayKeysUD = true;
      break;

    case "pageSetup":
      dom(pageSetup).show();
      _enableSampleKeys = false;
      _enableDayKeysLR = false;
      _enableDayKeysUD = false;
      break;
  }

  btns.removeClass("showing").attr("aria-selected", "false");
  const showingBtn = btns.filter('*[data-page="{0}"]'.filledWith(id));
  showingBtn.addClass("showing").attr("aria-selected", "true");
  // A click focuses the tab. The next number key turns that into a
  // :focus-visible ring, which stayed on the old tab after the page changed.
  const active = document.activeElement;
  if (active && active.closest(".selectPages")) {
    active.blur();
  }

  thisPage.show();
  pages.not(thisPage).hide();
  pages.css({
    visibility: "visible",
  });

  updatePageContentWhenVisible(_currentPageId, _di);

  putInStorageLocalAsync(localStorageKey.focusPage, id);
  putInStorageLocalAsync(localStorageKey.focusTimeAsOf, new Date().getTime());

  clearTimeout(_pageHitTimeout);

  // delay a bit, to ensure we are not just moving past this page
  if (tracker) {
    _pageHitTimeout = setTimeout(() => {
      tracker.sendPageId(id);
    }, 500);
  }

  dismissCollapsedSideMenu();
}

function updatePageContentWhenVisible(id, di) {
  switch (id) {
    case "pageCal1":
      dom("#otherPageTitle").html(getMessage("yearWithEra", di));
      break;

    case "pageDay":
      adjustHeight();
      break;

    case "pageEvents":
      BuildSpecialDaysTable(_di);
      break;

    case "pageCalGreg":
      if (_calGreg) {
        _calGreg.scrollToMonth(di.currentMonth);
      }
      break;

    case "pageCal2":
      if (_cal2) {
        _cal2.scrollToMonth(di.bMonth, true);
      }
      break;

    case "pageCal3":
      if (_cal3) {
        _cal3.scrollToMonth(di.bMonth, true);
      }
      break;

    case "pageReminders":
      dom("#otherPageTitle").html(getMessage("pick_pageReminders"));
      if (_pageReminders) {
        _pageReminders.showReminders();
      }
      break;

    case "pageExporter":
      dom("#otherPageTitle").html(getMessage("exporterTitle"));
      break;

    case "pagePlanner":
      dom("#otherPageTitle").html(getMessage("plannerTitle"));
      break;

    case "pageSetup":
      dom("#otherPageTitle").html(getMessage("pick_pageSetup"));
      break;

    //        case 'pageCustom':
    //            break;
  }
}

function resetPageForLanguageChange(id) {
  switch (id) {
    case "pageCal1":
      if (_cal1) {
        _cal1.resetPageForLanguageChange();
      }
      break;
    case "pageCalWheel":
      if (_calWheel) {
        _calWheel.resetPageForLanguageChange();
      }
      break;
    case "pageCalGreg":
      if (_calGreg) {
        _calGreg.resetPageForLanguageChange();
      }
      break;
    case "pageCal2":
      if (_cal2) {
        _cal2.resetPageForLanguageChange();
      }
      break;
    case "pageCal3":
      if (_cal3) {
        _cal3.resetPageForLanguageChange();
      }
      break;
    case "pagePlanner":
      if (_pagePlanner) {
        _pagePlanner.resetPageForLanguageChangeAsync(); // not using await
      }
      break;
  }
}

function updatePageContent(id, di) {
  switch (id) {
    case "pageDay": {
      const makeObj = (key, name) => ({
        name: name || getMessage(key, di),
        value: getMessage(`${key}Format`, di),
      });
      const dayDetails = [
        makeObj("DayOfWeek"),
        makeObj("DayOfMonth"),
        {
          name: getMessage("Month"),
          value: getMessage(di.bMonth ? "MonthFormatNormal" : "MonthFormatAyyam", di),
        },
        makeObj("YearOfVahid"),
        makeObj("Vahid", di.VahidLabelPri),
        makeObj("Kullishay", di.KullishayLabelPri),
        makeObj("YearOfEra"),
      ];
      const explain1 = getMessage("shoghiExample", di);
      const explain2 = getMessage("example2", di);

      dom("#upcoming").html(di.upcomingHtml);

      dom("#explain").html(explain1);
      dom("#explain2").html(explain2);
      dom("#ayyamIs0").html(getMessage("ayyamIs0").filledWith(bMonthNamePri[0]));
      dom("#dayDetails").html(`<dl>${"<dt>{^name}</dt><dd>{^value}</dd>".filledWithEach(dayDetails)}</dl>`);

      dom("#gDate").html(getMessage("gregorianDateDisplay", di));
      dom("#gDateDesc").html("({^currentRelationToSunset})".filledWith(di));
      dom("button.today").toggleClass("notToday", di.stamp !== _initialDiStamp.stamp);
      dom("#datePicker").val(di.currentDateString);

      addSamples(di);

      break;
    }

    case "pageEvents":
      BuildSpecialDaysTable(_di);
      break;

    case "pageCal1":
      if (_cal1) {
        _cal1.showCalendar(di);
      }
      break;

    case "pageCalWheel":
      if (_calWheel) {
        _calWheel.showCalendar(di);
      }
      break;

    case "pageCalGreg":
      if (_calGreg) {
        _calGreg.showCalendar(di);
      }
      break;

    case "pageCal2":
      if (_cal2) {
        _cal2.showCalendar(di);
      }
      break;

    case "pageCal3":
      if (_cal3) {
        _cal3.showCalendar(di);
      }
      break;

    case "pageLists":
      dom("#pageLists table tr.selected").removeClass("selected");
      dom("#pageLists table tr.selectedDay").removeClass("selectedDay");

      dom(".yearListNum{bYearInVahid}, .monthListNum{bMonth}".filledWith(di)).addClass("selected");
      if (di.bMonth !== 0) {
        dom(".dayListNum{bDay}, .weekdayListNum{bWeekday}".filledWith(di)).addClass("selectedDay");
      } else {
        // ayyam-i-ha
        dom(".weekdayListNum{bWeekday}".filledWith(di)).addClass("selectedDay");
      }

      break;

    case "pageFast":
      BuildSpecialDaysTable(_di);
      break;

    case "pageReminders":
      //if (_pageReminders) {
      //  _pageReminders.showReminders();
      //}
      break;

    case "pageExporter":
      if (_pageExporter) {
        _pageExporter.updateYear(true);
      }
      break;

    case "pagePlanner":
      if (_pagePlanner) {
        //_pagePlanner.updateYear(true);
      }
      break;

    case "pageCustom":
      if (_pageCustom) {
        _pageCustom.updateDate();
      }
      break;
  }
}

function changeInVahid(ev) {
  if (_showingInfo) {
    return;
  }

  ev.cancelBubble = true;
  ev.stopPropagation();
  if (ev.type === "keydown") {
    return; // wait for keypress
  }

  let bKullishay = dom(".bKullishayPicker").val();
  if (bKullishay === "") return;
  bKullishay = +bKullishay;

  let bVahid = dom(".bVahidPicker").val();
  if (bVahid === "") return;
  bVahid = +bVahid;

  let bYearInVahid = dom(".bYearInVahidPicker").val();
  if (bYearInVahid === "") return;
  bYearInVahid = +bYearInVahid;

  const maxKullishay = 3;

  // fix to our supported range
  if (bYearInVahid < 1) {
    bVahid--;
    if (bVahid < 1) {
      bKullishay--;
      if (bKullishay < 1) {
        bKullishay = 1;
      } else {
        bVahid = 19;
        bYearInVahid = 19;
      }
    } else {
      bYearInVahid = 19;
    }
  }
  if (bYearInVahid > 19) {
    bVahid++;
    if (bVahid > 19) {
      bKullishay++;
      if (bKullishay > maxKullishay) {
        bKullishay = maxKullishay;
      } else {
        bVahid = 1;
        bYearInVahid = 1;
      }
    } else {
      bYearInVahid = 1;
    }
  }

  if (bVahid < 1) {
    bKullishay--;
    if (bKullishay < 1) {
      bKullishay = 1;
    } else {
      bVahid = 19;
    }
  }
  if (bVahid > 19) {
    bKullishay++;
    if (bKullishay > maxKullishay) {
      bKullishay = maxKullishay;
    } else {
      bVahid = 1;
    }
  }

  if (bKullishay < 1) {
    bKullishay = 1;
  }
  if (bKullishay > maxKullishay) {
    bKullishay = maxKullishay;
  }

  tracker.sendEvent("changeInVahid", `${bKullishay}-${bVahid}-${bYearInVahid}`);

  const year = Math.min(1000, 19 * 19 * (bKullishay - 1) + 19 * (bVahid - 1) + bYearInVahid);
  changeYear(null, null, year);
}

function changeToBDate(ev) {
  if (_showingInfo) {
    return;
  }
  ev.cancelBubble = true;
  ev.stopPropagation();
  if (ev.type === "keydown") {
    return; // wait for keypress
  }

  const input = dom(ev.target);
  let bYear = input.hasClass("bYearPicker") ? input.val() : dom(".bYearPicker").val(); // we have 2... use this one
  if (bYear === "") return;
  bYear = +bYear;
  // fix to our supported range
  if (bYear < 1) bYear = 1;
  if (bYear > 1000) bYear = 1000;

  const bMonth = dom("#bMonthPicker").val(); // month and day will be fixed by getGDate
  if (bMonth === "") return;

  const bDay = dom("#bDayPicker").val();
  if (bDay === "") return;

  tracker.sendEvent("changeToBDate", `${bYear}.${bMonth}.${bDay}`);

  try {
    const gDate = _holyDaysEngine.getGDate(+bYear, +bMonth, +bDay, true);

    setFocusTime(gDate);

    refreshDateInfo();

    //    _changingBDate = true;
    showInfo();
    _changingBDate = false;
  } catch (error) {
    console.log(error);
  }
}

function addSamples(di) {
  // prepare samples
  clearSamples();

  let msg;
  const notInMessagesJson = "_$$$_";
  if (_pageCustom) {
    _pageCustom.clearFromFirstPage();
  }

  const sampleGroupNum = 1;
  for (let sampleNum = 1; sampleNum < 30; sampleNum++) {
    const key = "sampleGroup{0}_{1}".filledWith(sampleGroupNum, sampleNum);
    msg = getMessage(key, di, notInMessagesJson);
    if (msg === notInMessagesJson) {
      continue;
    }
    addSample(msg, getMessage(key), sampleGroupNum);
  }
  if (_pageCustom) {
    _pageCustom.updateFirstPage();
  }

  //dom('#sampleFootnote').toggle(showFootnote);
  //<div id=sampleFootnote data-msg="_id_"></div>
}

function keyPressed(ev) {
  if (ev.altKey) {
    return;
  }

  if (ev.target.tagName === "INPUT" && ev.target.type === "text") {
    //don't intercept in text
    return;
  }
  if (
    (ev.key === "Escape" || ev.which === 27) &&
    ev.target.tagName !== "INPUT" &&
    ev.target.tagName !== "TEXTAREA" &&
    ev.target.tagName !== "SELECT" &&
    dismissCollapsedSideMenu()
  ) {
    ev.preventDefault();
    return;
  }
  const key = String.fromCharCode(ev.which) || "";
  // console.log(key, ev.which, ev.ctrlKey, ev.shiftKey, ev.altKey, ev.metaKey, ev.target.tagName, ev.target.type);
  switch (ev.which) {
    // case 65:
    //   // Alt+A -- change lang to/from Arabic - mostly for during development and demos, not translatable
    //   if (ev.altKey) {
    //     common.useArNames = !common.useArNames;
    //     ApplyLanguage();
    //     ev.preventDefault();
    //     return;
    //   }
    //   break;

    case 18:
      return; // 08 (ALT) causes a crashes

    case 37: //left
      if (ev.shiftKey) {
        changeYear(null, -1);
        ev.preventDefault();
      } else {
        if (ev.ctrlKey) {
          changeDay(null, -7);
          ev.preventDefault();
        } else {
          if (_enableDayKeysLR) {
            changeDay(null, -1);
            ev.preventDefault();
          }
        }
      }
      return;
    case 39: //right
      if (ev.shiftKey) {
        changeYear(null, 1);
        ev.preventDefault();
      } else {
        if (ev.ctrlKey) {
          changeDay(null, 7);
          ev.preventDefault();
        } else {
          if (_enableDayKeysLR) {
            changeDay(null, 1);
            ev.preventDefault();
          }
        }
      }
      return;

    case 38: //up
      if (_enableDayKeysUD) {
        if (_upDownKeyDelta) {
          changeDay(null, 0 - _upDownKeyDelta(-1));
          ev.preventDefault();
        }
      }
      return;
    case 40: //down
      if (_enableDayKeysUD) {
        if (_upDownKeyDelta) {
          changeDay(null, _upDownKeyDelta(1));
          ev.preventDefault();
        }
      }
      return;

    case 33: //pgup
      changePage(null, -1);
      ev.preventDefault();
      return;
    case 34: //pgdn
      changePage(null, 1);
      ev.preventDefault();
      return;

    case 36: //home
      changeDay(null, 0);
      ev.preventDefault();
      return;

    case 191: // slash
      toggleEveOrDay(!_di.bNow.eve);
      ev.preventDefault();
      return;
  }

  //log(ev.which);
  if (_enableSampleKeys && !ev.ctrlKey) {
    try {
      const sample = dom(`#key${key}`);
      if (sample.length) {
        sample.trigger("click"); // effective if a used letter is typed
        ev.preventDefault();
      }
    } catch (ex) {
      // ignore an invalid selector
    }
  }

  if (_currentPageId === "pageEvents") {
    // don't require ALT...
    try {
      dom(`input[accessKey=${key}]`, "#pageEvents").click();
      dom(`select[accessKey=${key}]`, "#pageEvents").click();
    } catch (e) {
      // key may have odd symbol in it
    }
  }

  if (key === getMessage("keyToOpenInTab") && ev.shiftKey) {
    openInTab();
  }

  if (ev.target.tagName !== "INPUT" && ev.target.tagName !== "TEXTAREA") {
    let pageNum = +key;
    const keyCode = key.charCodeAt(0);
    // biome-ignore lint/suspicious/noDoubleEquals: <explanation>
    let validPagePicker = key == pageNum && keyCode > 32; // don't use ===
    if (!validPagePicker) {
      if (key >= "a" && key <= "i") {
        pageNum = keyCode - 96;
        validPagePicker = true;
      }

      let extraKeys;
      switch (browserHostType) {
        case browserType.Chrome:
          extraKeys = {
            dash: 189,
            equal: 187,
          };
          break;
        case browserType.Firefox:
          extraKeys = {
            dash: 173,
            equal: 61,
          };
          break;
      }
      if (ev.which === extraKeys.dash) {
        // -  (next after 8,9,0...)
        pageNum = 11;
        validPagePicker = true;
      }
      if (ev.which === extraKeys.equal) {
        // =  (next after 8,9,0...)
        pageNum = 12;
        validPagePicker = true;
      }
      //log(ev.which);
    }

    if (validPagePicker) {
      if (pageNum === 0) {
        pageNum = 10;
      }
      const pageButtons = dom(".selectPages button").filter(":visible");
      if (pageNum > 0 && pageNum <= pageButtons.length) {
        const id = pageButtons.eq(pageNum - 1).data("page");
        showPage(id);
      }
    }
  }

  return;
}

function addSample(info, format, group) {
  sampleNum++;

  const letter = String.fromCharCode(64 + sampleNum);
  const sample = {
    value: "",
    currentTime: false,
    letter: letter,
    tooltip: getMessage("pressKeyOrClick", letter),
  };

  if (typeof info === "string") {
    sample.value = info;
  } else {
    Object.assign(sample, info);
  }
  sample.currentNote = sample.currentTime ? " *" : "";
  if (_pageCustom) {
    _pageCustom.addFromFirstPage(letter, format);
  }

  // also in pageCustom
  dom("#samples")
    .find(`#sampleList${group}`)
    .append(
      (
        '<div><button title="{tooltip}"' +
        ' type=button data-letter={letter} id="key{letter}">{letter}{currentNote}</button>' +
        " <span>{^value}</span></div>"
      ).filledWith(sample)
    );
}

function clearSamples() {
  sampleNum = 0;
  const samplesDiv = dom("#samples");
  samplesDiv.find("#sampleList1").text("");
  //samplesDiv.find('#sampleList2').text('');
}

function copySample(ev) {
  const btn = dom(ev.target);
  const letter = btn.text();
  tracker.sendEvent("sample", letter);

  const div = btn.closest("div");
  const text = div.find("span").text();
  navigator.clipboard.writeText(text).catch((error) => {
    console.warn("Copy failed", error);
  });

  div.addClass("copied");
  btn.text(getMessage("copied"));
  setTimeout(() => {
    div.removeClass("copied");
    btn.text(btn.data("letter"));
    if (!_inTab) {
      window.close();
    }
  }, 1000);
}

function toggleEveOrDay(toEve) {
  setFocusTime(getFocusTime());
  const toEve2 = typeof toEve === "boolean" ? toEve : !_di.bNow.eve;
  if (toEve2) {
    _focusTime.setHours(23, 55, 0, 0);
  } else {
    _focusTime.setHours(12, 0, 0, 0);
  }

  putInStorageLocalAsync(localStorageKey.focusTimeIsEve, toEve2);
  if (tracker) {
    tracker.sendEvent("toggleEveDay", toEve2 ? "Eve" : "Day");
  }

  refreshDateInfo();
  showInfo();
}

function moveDays(ev) {
  const input = dom("input.jumpTo");
  let days = +input.val();
  if (!days) {
    days = 0;
    input.val(days);
  } else {
    const min = +input.attr("min");
    if (days < min) {
      days = min;
      input.val(days);
    } else {
      const max = +input.attr("max");
      if (days > max) {
        days = max;
        input.val(days);
      }
    }
  }
  putInStorageSyncAsync(syncStorageKey.jumpTo, days);
  tracker.sendEvent("jumpDays", days);

  if (!days) {
    return;
  }
  const target = new Date(_di.currentTime);
  target.setTime(target.getTime() + days * 864e5);
  setFocusTime(target);
  refreshDateInfo();
  showInfo();
}

function jumpToDate(ev) {
  const date = dayjs(dom(ev.target).val()).toDate();
  if (!Number.isNaN(date)) {
    setFocusTime(date);

    refreshDateInfo();
    showInfo();
  }
}

function changeYear(ev, delta, targetYear) {
  const delta2 = ev ? +dom(ev.target).data("delta") : +delta;

  const year = targetYear ? targetYear : _di.bYear + delta2;
  const gDate = _holyDaysEngine.getGDate(year, _di.bMonth, _di.bDay, true);
  setFocusTime(gDate);

  tracker.sendEvent("changeYear", delta2);

  refreshDateInfo();
  showInfo();
}

function changeDay(ev, delta) {
  const delta2 = ev ? +dom(ev.target).data("delta") : +delta;

  if (delta2 === 0) {
    // reset to real time
    putInStorageLocalAsync(localStorageKey.focusTimeIsEve, null);
    setFocusTime(wallNow());
  } else {
    const time = getFocusTime();
    if (_di.bNow.eve) {
      time.setHours(23, 55, 0, 0);
    } else {
      time.setHours(12, 0, 0, 0);
    }
    time.setDate(time.getDate() + delta2);
    setFocusTime(time);
  }

  if (tracker) {
    tracker.sendEvent("changeDay", delta2);
  }

  refreshDateInfo();

  if (_di.stamp === _initialDiStamp.stamp) {
    putInStorageLocalAsync(localStorageKey.focusTimeIsEve, null);
  }

  if (_di.bNow.eve) {
    _focusTime.setHours(23, 55, 0, 0);
  } else {
    _focusTime.setHours(12, 0, 0, 0);
  }

  showInfo();

  if (delta2 === 0) {
    showWhenResetToNow();
  }
}

function showWhenResetToNow() {
  _initialDiStamp = getDateInfo(wallNow(), true);
  if (_cal2) {
    _cal2.showTodayTime();
  }
  if (_cal3) {
    _cal3.showTodayTime();
  }
}

function fillSetup() {
  const optedOut = common.optedOutOfGoogleAnalytics === true;
  const cb = dom("#setupOptOut");
  cb.prop("checked", optedOut);
  cb.on("change", () => {
    const optingOut = cb.prop("checked");
    if (optingOut) {
      tracker.sendEvent("optOut", optingOut);
    }
    putInStorageSyncAsync(syncStorageKey.optOutGa, optingOut);
    common.optedOutOfGoogleAnalytics = optingOut;

    if (!optingOut) {
      tracker.sendEvent("optOut", optingOut);
    }
  });

  startFillingLanguageInput();
  // console.log('finished call to start filling')

  const colorInput = dom("#setupColor");
  colorInput.val(common.iconTextColor);
  colorInput.on("change", () => {
    const newColor = colorInput.val();
    putInStorageLocalAsync(localStorageKey.iconTextColor, newColor);
    common.iconTextColor = newColor;
    showIcon();
  });

  dom("#inputLat").val(common.locationLat);
  dom("#inputLng").val(common.locationLong);
  updateLocationManualLabel();
}

/**
 * Scan all the language files and fill the language select
 * @param {*} select
 */
function startFillingLanguageInput() {
  const langs = [];

  // knownLocaleFolders matches the _locales folders. Chrome used to discover
  // them with runtime.getPackageDirectoryEntry, which Firefox does not provide.
  const loaders = Object.keys(knownLocaleFolders).map(async (langToLoad) => {
    const messages = await loadLocaleMessageFileAsync(langToLoad);

    const langLocalMsg = messages.rbDefLang_Local;
    const name = langLocalMsg ? langLocalMsg.message : langToLoad;

    const enNameMsg = messages.translationEnglishName;
    const english = enNameMsg ? enNameMsg.message : "";

    const info = {
      code: langToLoad,
      name: name || "",
      english: english === name || english === langToLoad ? "" : english,
      pct: Math.min(100, Math.round((Object.keys(messages).length / _numMessagesEn) * 100)),
    };
    info.sort = info.english || info.name || info.code;
    langs.push(info);
  });

  Promise.all(loaders).then(() => {
    const setupOptions = [];
    const todayOptions = [];
    langs.sort((a, b) => (a.sort > b.sort ? 1 : -1));
    for (let n = 0; n < langs.length; n++) {
      const info = langs[n];
      const englishPrefix = info.english ? `${info.english} / ` : "";
      // Setup keeps the code and percent. The Today menu is the same list, without that detail.
      setupOptions.push(
        "<option value={0}>{3}{1} ... {0} ... {2}%</option>".filledWith(info.code, info.name, info.pct, englishPrefix)
      );
      todayOptions.push("<option value={0}>{2}{1}</option>".filledWith(info.code, info.name, englishPrefix));
    }
    dom("#setupLang").html(setupOptions.join(""));
    dom("#todayLang").html(todayOptions.join(""));

    const selects = dom(".langPicker");
    selects.val(common.languageCode);

    const setup = dom("#setupLang");
    if (setup[0] && setup[0].selectedIndex === -1) {
      // UI language (for example en-US) has no _locales folder. Prefer the base language.
      const base = (common.languageCode || "").slice(0, 2);
      selects.val(base);
      if (setup[0].selectedIndex === -1) {
        selects.val("en");
      }
      common.languageCode = setup.val();
      putInStorageSyncAsync(syncStorageKey.language, common.languageCode);
    }

    const todaySelected = dom("#todayLang")[0];
    if (todaySelected && todaySelected.selectedOptions[0]) {
      todaySelected.title = todaySelected.selectedOptions[0].text;
    }

    const pctSpan = dom("#setupLangPct");
    if (setup.val() === "en") {
      pctSpan.hide();
    } else {
      const msg =
        _rawMessageTranslationPct === 100 ? getMessage("setupLangPct100") : getMessage("setupLangPct").filledWith(_rawMessageTranslationPct);
      pctSpan.html(msg).show();
    }

    langSelectChanged();
  });
}

async function langSelectChanged(ev) {
  const select = ev && ev.target ? dom(ev.target) : dom("#setupLang");
  const lang = select.val();
  if (!lang) {
    return;
  }

  dom(".langPicker").not(select).val(lang);

  if (lang === common.languageCode) {
    return;
  }

  // The geocode request reads common.languageCode. Set it, and persist it,
  // before the worker looks the place name up again.
  common.languageCode = lang;
  await putInStorageSyncAsync(syncStorageKey.language, lang);

  try {
    const response = await browser.runtime.sendMessage({ action: "languageChanged" });
    if (response && response.locationName) {
      common.locationName = response.locationName;
      common.locationNameKnown = response.locationNameKnown;
      refreshShownLocationNames();
    }
  } catch (error) {
    console.log(error);
  }

  // reload to apply new language
  // biome-ignore lint/correctness/noSelfAssign: <explanation>
  location.href = location.href;
}

let updateLocationTimer = null;

async function updateLocationAsync(immediately) {
  if (!immediately) {
    clearTimeout(updateLocationTimer);
    updateLocationTimer = setTimeout(async () => {
      await updateLocationAsync(true);
    }, 1000);
    return;
  }

  const inputLat = dom("#inputLat");
  let lat = +inputLat.val();

  const inputLng = dom("#inputLng");
  let lng = +inputLng.val();

  if (lat === 0 || Math.abs(lat) > 85) {
    inputLat.addClass("error");
    lat = 0;
  }
  if (lng === 0 || Math.abs(lng) > 180) {
    inputLng.addClass("error");
    lng = 0;
  }
  if (lat === 0 || lng === 0) {
    return;
  }
  inputLat.removeClass("error");
  inputLng.removeClass("error");

  let updateNeeded = !common.locationNameKnown; // if we don't have the name, we need to get it
  let placeChanged = false;
  if (+common.locationLat !== lat) {
    common.locationLat = lat;
    updateNeeded = true;
    placeChanged = true;
  }
  if (+common.locationLong !== lng) {
    common.locationLong = lng;
    updateNeeded = true;
    placeChanged = true;
  }
  if (placeChanged) {
    clearLocationNameCache();
    if (typeof assignLocationTimeZone === "function") {
      assignLocationTimeZone();
    }
  }

  if (updateNeeded) {
    _knownDateInfos = {};
    common.locationKnown = true;
    common.locationNameKnown = false;
    common.locationName = getMessage("browserActionTitle"); // temp until we get it
    await persistLocationAsync();

    await refreshDateInfoAndShowAsync();
    await notifyLocationChanged();
    await startGetLocationNameAsync();
  }
}

function fillStatic() {
  let nameList = [];
  let i;
  for (i = 1; i < bMonthNameAr.length; i++) {
    nameList.push({
      num: i,
      arabic: bMonthNameAr[i],
      meaning: bMonthMeaning[i],
    });
  }
  dom("#monthListBody").html(
    '<tr class="dayListNum{num} monthListNum{num}"><td>{num}</td><td>{arabic}</td><td>{meaning}</td></tr>'.filledWithEach(nameList)
  );

  nameList = [];
  for (i = 1; i < bWeekdayNameAr.length; i++) {
    const gDay = i < 2 ? 5 + i : i - 2;
    const eveDay = gDay === 0 ? 6 : gDay - 1;
    nameList.push({
      num: i,
      arabic: bWeekdayNameAr[i],
      meaning: bWeekdayMeaning[i],
      equiv: `${gWeekdayShort[eveDay]}/${gWeekdayLong[gDay]}`,
    });
  }
  dom("#weekdayListBody").html(
    "<tr class=weekdayListNum{num}><td>{num}</td><td>{arabic}</td><td>{meaning}</td><td>{equiv}</td></tr>".filledWithEach(nameList)
  );

  nameList = [];
  for (i = 1; i < bYearInVahidNameAr.length; i++) {
    nameList.push({
      num: i,
      arabic: bYearInVahidNameAr[i],
      meaning: bYearInVahidMeaning[i],
    });
  }
  dom("#yearListBody").html("<tr class=yearListNum{num}><td>{num}</td><td>{arabic}</td><td>{meaning}</td></tr>".filledWithEach(nameList));
}

function fillEventStart() {
  // Clock labels, not instants. 6:00 pm stays 6:00 pm at the saved place.
  const startTimes = [];
  for (let h = 1800; h <= 2000; h += 100) {
    for (let m = 0; m <= 30; m += 30) {
      startTimes.push({
        v: h + m,
        t: formatHoursMinutes(h / 100, m),
      });
      if (h === 2000) {
        break; // to end at 8pm
      }
    }
  }
  dom("#eventStart").html("<option value={v}>{t}</option>".filledWithEach(startTimes)).val(common.eventStart);
}

function fillWeekStart() {
  const choices = [
    { v: "6", t: getMessage("weekStartSaturday") },
    { v: "0", t: getMessage("weekStartSunday") },
    { v: "1", t: getMessage("weekStartMonday") },
  ];
  dom("#weekStart").html("<option value={v}>{t}</option>".filledWithEach(choices)).val(normalizeWeekStart(common.weekStart));
}

function SetFiltersForSpecialDaysTable(ev) {
  let includeFeasts = dom("#includeFeasts").prop("checked");
  let includeHolyDays = dom("#includeHolyDays").prop("checked");
  let includeOtherHolyDays = dom("#includeOtherHolyDays").prop("checked");

  if (!includeFeasts && !includeHolyDays && !includeOtherHolyDays) {
    if (ev) {
      // all turned off? turn one back on so the list is not empty
      const clicked = dom(ev.target).closest("input").attr("id");
      dom(clicked === "includeFeasts" ? "#includeHolyDays" : "#includeFeasts").prop("checked", true);
    } else {
      //default to the work-suspended Holy Days
      dom("#includeHolyDays").prop("checked", true);
    }
    includeFeasts = dom("#includeFeasts").prop("checked");
    includeHolyDays = dom("#includeHolyDays").prop("checked");
    includeOtherHolyDays = dom("#includeOtherHolyDays").prop("checked");
  }

  putInStorageSyncAsync(syncStorageKey.includeFeasts, includeFeasts);
  putInStorageSyncAsync(syncStorageKey.includeHolyDays, includeHolyDays);
  putInStorageSyncAsync(syncStorageKey.includeOtherHolyDays, includeOtherHolyDays);
  common.includeFeasts = includeFeasts;
  common.includeHolyDays = includeHolyDays;
  common.includeOtherHolyDays = includeOtherHolyDays;
  dom("#specialListsTable")
    .toggleClass("Feasts", includeFeasts)
    .toggleClass("HolyDays", includeHolyDays)
    .toggleClass("OtherHolyDays", includeOtherHolyDays);
}

let _lastSpecialDaysYear = 0;

function BuildSpecialDaysTable(di) {
  const year = di.bNow.y;
  if (_lastSpecialDaysYear === year) {
    return;
  }

  _lastSpecialDaysYear = year;
  const dayInfos = _holyDaysEngine.prepareDateInfos(year);

  SetFiltersForSpecialDaysTable();

  dayInfos.forEach((dayInfo, i) => {
    if (dayInfo.Type === "Today") {
      // an old version... remove Today from list
      dayInfos.splice(i, 1);
      i--;
    }
  });

  const defaultEventStart = dom("#eventStart").val() || common.eventStart;

  dayInfos.forEach((dayInfo) => {
    const targetDi = getDateInfo(dayInfo.GDate);
    let tempDate = null;
    dayInfo.di = targetDi;
    dayInfo.D = `${targetDi.bMonthNamePri} ${targetDi.bDay}`;
    dayInfo.G = getMessage("evePartOfDay", targetDi);
    dayInfo.Sunset = targetDi.startingSunsetDesc;
    dayInfo.StartTime = null;
    dayInfo.EventTime = null;
    dayInfo.ST = null;
    dayInfo.STClass = null;
    dayInfo.NoWork = null;
    dayInfo.TypeShort = null;
    dayInfo.DefaultTimeClass = null;
    dayInfo.RowClass = null;
    let targetTime = dayInfo.Time || defaultEventStart;

    if (dayInfo.Type === "M") {
      dayInfo.A = getMessage("FeastOf").filledWith(targetDi.bMonthNameSec);
    }
    if (dayInfo.Type.slice(0, 1) === "H") {
      dayInfo.A = getMessage(dayInfo.NameEn);
    }
    if (dayInfo.Type === "HS") {
      dayInfo.NoWork = getMessage("mainPartOfDay", targetDi);
    }
    if (dayInfo.Special && dayInfo.Special.slice(0, 5) === "AYYAM") {
      dayInfo.A = getMessage(dayInfo.NameEn);
    }

    if (dayInfo.Type === "Fast") {
      const sunrise = targetDi.frag2SunTimes.sunrise;
      dayInfo.FastSunrise = sunrise ? getTimeDisplay(sunrise) : "?";
      dayInfo.FastSunset = sunrise ? getTimeDisplay(targetDi.frag2SunTimes.sunset) : "?";
      dayInfo.FastDay = getMessage("mainPartOfDay", targetDi);
      if (targetDi.frag2Weekday === 6) {
        dayInfo.RowClass = "FastSat";
      }
    }

    if (targetTime === "SS2" || targetTime) {
      tempDate = eventStartInstant(targetDi.frag1, targetTime, targetDi.frag1SunTimes.sunset);
      dayInfo.Event = {
        time: tempDate,
      };
      dayInfo.StartTime = getTimeDisplay(dayInfo.Event.time);
      addEventTime(dayInfo.Event);
      dayInfo.EventTime = getMessage("eventTime", dayInfo.Event);
    }

    if (dayInfo.Time) {
      if (dayInfo.Type !== "Today") {
        const observed = dayInfo.Event && dayInfo.Event.time;
        const noteKey = specialTimeNoteKey(dayInfo.Time, targetDi.frag1, observed);
        if (noteKey) {
          dayInfo.ST = getMessage(noteKey);
          dayInfo.STClass = " SpecialTime";
        }
      }
    } else {
      dayInfo.DefaultTimeClass = " Default";
    }

    dayInfo.EventCell = eventTimeCell(dayInfo.EventTime, dayInfo.ST);

    dayInfo.date = getMessage("upcomingDateFormat", targetDi);

    if (dayInfo.Type.substring(0, 1) === "H") {
      dayInfo.TypeShort = " H";
    }
  });

  const rowTemplate = [];
  rowTemplate.push('<tr class="{Type}{TypeShort}{DefaultTimeClass}{STClass}">');
  rowTemplate.push("<td>{D}</td>");
  rowTemplate.push("<td class=name>{A}</td>"); //{STColSpan}
  rowTemplate.push("<td class=forHD>{NoWork}</td>");
  rowTemplate.push('<td class=eventTime>{^EventCell}</td>'); // {isEve}
  rowTemplate.push("<td>{G}</td>");
  rowTemplate.push("</tr>");
  dom("#specialListBody").html(rowTemplate.join("").filledWithEach(dayInfos.filter((el) => el.Type !== "Fast")));

  dom("#specialDaysTitle").html(getMessage("specialDaysTitle", di));

  const fastRowTemplate = [];
  fastRowTemplate.push('<tr class="{RowClass}">');
  fastRowTemplate.push("<td>{D}</td>");
  fastRowTemplate.push("<td class=centered>{FastSunrise}</td>");
  fastRowTemplate.push("<td class=centered>{FastSunset}</td>");
  fastRowTemplate.push("<td>{FastDay}</td>");
  fastRowTemplate.push("</tr>");

  dom("#fastListBody").html(fastRowTemplate.join("").filledWithEach(dayInfos.filter((el) => el.Type === "Fast")));

  dom("#fastDaysTitle").html(getMessage("fastDaysTitle", di));
}

// chrome:// and edge:// shortcut pages. Firefox has no equivalent page; about:addons
// is where its shortcut manager is opened from.
function shortcutSettingsUrl(userAgent) {
  const ua = userAgent || navigator.userAgent || "";
  if (/\bEdg\//.test(ua)) {
    return "edge://extensions/shortcuts";
  }
  if (/\bFirefox\//.test(ua)) {
    return "about:addons";
  }
  return "chrome://extensions/shortcuts";
}

function showSetShortcutLink(el) {
  const url = shortcutSettingsUrl();
  const label = getMessage("shortcutKeyNone");
  const tip = getMessage("shortcutKeyNoneTitle");
  el.empty();
  el.attr("title", tip);
  const link = dom("<a>", {
    href: url,
    text: label,
    title: tip,
  });
  link.on("click", (event) => {
    event.preventDefault();
    browser.tabs.create({ url: url });
  });
  el.append(link);
}

function showShortcutKeys() {
  const el = dom("#shortcutKeys");
  if (!el.length) {
    return;
  }
  // Only the shortcut that opens this popup. Dev builds also register
  // wxt:reload-extension (Alt+R); showing that made the hint look assigned
  // while the key did not open the calendar.
  if (!browser.commands || !browser.commands.getAll) {
    showSetShortcutLink(el);
    return;
  }
  browser.commands
    .getAll()
    .then((commands) => {
      const openPopup = (commands || []).find((command) => command.name === "_execute_action");
      const shortcut = openPopup && openPopup.shortcut;
      if (shortcut) {
        el.empty().text(shortcut);
        el.attr("title", getMessage("shortcutKeyTitle"));
        return;
      }
      showSetShortcutLink(el);
    })
    .catch(() => {
      showSetShortcutLink(el);
    });
}

function showLocation() {
  updateLocationNameElements();
  dom("#locationErrorHolder").toggle(!common.locationKnown);
}

function hideCal1() {
  dom("#iFrameCal1").hide();
}

function showCal1() {
  const iframe = dom("#iFrameCal1");
  if (iframe.is(":visible")) {
    iframe.hide();
  } else {
    if (!iframe.attr("src")) {
      iframe.attr("src", "cal1.html").fadeIn();
    } else {
      iframe.show();
    }
  }
}

function adjustHeight() {
  // try to ensure that the tabs are not longer than page1 content
  //let content = dom('.mainMiddle');
  //let contentHeight = content.height();
  //let tabsHeight = dom('.selectPages').prop('scrollHeight');
  //if (tabsHeight > contentHeight) {
  //  content.css("min-height", (5 + tabsHeight) + 'px');
  //}
}

function prepareDefaultsInPopup() {
  let includeFeasts = common.includeFeasts;
  let includeHolyDays = common.includeHolyDays;
  if (typeof includeFeasts === "undefined" && typeof includeHolyDays === "undefined") {
    includeFeasts = false;
    includeHolyDays = true;
  }

  if (typeof common.includeOtherHolyDays === "undefined") {
    common.includeOtherHolyDays = !!includeHolyDays;
  }

  dom("#includeFeasts").prop("checked", includeFeasts || false);
  dom("#includeHolyDays").prop("checked", includeHolyDays || false);
  dom("#includeOtherHolyDays").prop("checked", common.includeOtherHolyDays || false);

  let showPointer = common.showPointer;
  if (typeof showPointer === "undefined") {
    showPointer = true;
  }
  const clockMode = !!common.clockMode;
  if (clockMode) {
    showPointer = false;
  }
  dom("#cbShowPointer").prop("checked", showPointer);
  dom("#cbClockMode").prop("checked", clockMode);
  
  // Initialize icon color controls
  updateIconColorControls();
}

function UpdateLanguageBtn() {
  dom(`#rbDefLang_${common.useArNames ? "Ar" : "Local"}`).prop("checked", true);
}

function updateIconColorControls() {
  // Set the radio button based on the current mode
  dom(`#rbIconColor_${common.iconTextColorMode === "auto" ? "Auto" : "Manual"}`).prop("checked", true);
  
  // Set the color picker value and enable/disable based on mode
  dom("#iconColorPicker").val(common.iconTextColor);
  dom("#iconColorPicker").prop("disabled", common.iconTextColorMode === "auto");
}

function updateTabNames() {
  dom(".selectPages .buttons").attr({ role: "tablist", "aria-orientation": "vertical" });
  dom(".selectPages button")
    .filter(":visible")
    .each((i, el) => {
      const tab = dom(el);
      const pageId = tab.data("page");
      const name = tab.text();
      const n = common.numberFormatter.format(i + 1);
      tab.empty();
      tab.append(dom("<span>", { class: "tabNum", "aria-hidden": "true", text: n }));
      tab.append(dom("<span>", { class: "tabName", text: name }));
      tab.attr({
        role: "tab",
        id: `tab_${pageId}`,
        "aria-controls": pageId,
        "aria-selected": "false",
        "aria-label": `${n} ${name}`,
      });
      dom(`#${pageId}`).attr({
        role: "tabpanel",
        "aria-labelledby": `tab_${pageId}`,
      });
      _pageIdList.push(pageId);
    });
}

function showBtnOpen() {
  browser.tabs.getCurrent().then((tab) => {
    if (tab) {
      _inTab = true;
      dom("body").addClass("inTab");
      watchSideMenuViewport();
      dom("#btnPrint").show();
    } else {
      dom("#btnOpen").show();
    }
  });
}

function finishFirstPopup() {
  dom(".buttons").removeClass("fakeHover");
  dom(".buttons").off("mouseover", finishFirstPopup);
  putInStorageLocalAsync(localStorageKey.firstPopup, false);
}

async function prepare2() {
  _initialStartupDone = true;

  updateLoadProgress("prepare2 start");

  updateLoadProgress("send event");

  tracker.sendEvent("opened");
  tracker.sendPageId(_currentPageId);

  if (common.firstPopup) {
    // first time popup is opened after upgrading to newest version
    dom(".buttons").addClass("fakeHover").on("mouseover", finishFirstPopup);
    setTimeout(finishFirstPopup, 4000);
  }

  updateLoadProgress("fill eventStart");
  fillEventStart();
  fillWeekStart();

  updateLoadProgress("fill static");
  fillStatic();

  updateLoadProgress("fill setup");
  fillSetup();

  updateLoadProgress("localize");
  localizeHtml("#pageLists");

  updateLoadProgress("cal1");
  _cal1 = Cal1(_di);
  _cal1.showCalendar(_di);

  updateLoadProgress("calWheel");
  _calWheel = CalWheel();
  _calWheel.showCalendar(_di);

  updateLoadProgress("calGreg");
  _calGreg = CalGreg();
  _calGreg.showCalendar(_di);

  updateLoadProgress("cal2");
  _cal2 = Cal2();
  _cal2.showCalendar(_di);

  updateLoadProgress("cal3");
  _cal3 = Cal3();
  _cal3.showCalendar(_di);

  if (_remindersEnabled) {
    updateLoadProgress("reminder definitions");
    _pageReminders = PageReminders();
  }
  dom("#btnPageReminders").toggle(_remindersEnabled);

  updateLoadProgress("export & planner");
  _pageExporter = PageExporter();
  _pagePlanner = await PagePlannerAsync();

  updateLoadProgress("finish");
  dom("#version").attr("href", getMessage(`${browserHostType}_History`));
  dom("#linkWebStore").attr("href", getMessage(`${browserHostType}_WebStore`));
  dom("#linkWebStoreSupport").attr("href", getMessage(`${browserHostType}_WebStoreSupport`));

  if (_currentPageId !== "pageDay") {
    adjustHeight();
    dom("#initialCover").hide();
  }

  if (_di.stamp !== _initialDiStamp.stamp) {
    highlightGDay();
  }
}

function updateLoadProgress(comment) {
  _loadingNum++;
  //  let time = new Date().getTime();
  //  if (_lastLoadingTime) {
  //    let elapsed = `${_lastLoadingComment} (${time - _lastLoadingTime})`;
  //
  //    console.log(_loadingNum, elapsed);
  //  }
  //  _lastLoadingTime = new Date().getTime();
  //  _lastLoadingComment = comment;
  dom("#loadingCount").text(new Array(_loadingNum + 1).join("."));
}

dom(async () => {
  await prepareForBackgroundAndPopupAsync();
  await prepareSharedForPopup();
  
  // Initialize icon color controls
  if (typeof updateIconColorControls === 'function') {
    updateIconColorControls();
  }
});
