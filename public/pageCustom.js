var PageCustom = function () {
  var _currentEditId = 0;
  var _currentUseForSample = false;
  var _samplesAddedToFirstPage = false;
  var _itemsForDefaultSelects = [];
  function preparePartsList() {
    var parts = [];
    var source = shallowCloneOf(_di);
    var partsToSkip = ";upcomingHtml;bNow;frag1SunTimes;frag2SunTimes;frag1;frag2;currentTime;stamp;";
    for (var partName in source) {
      // TODO verify this is correct
      if (Object.prototype.hasOwnProperty.call(source, partName)) {
        if (partsToSkip.search(";".concat(partName, ";")) !== -1) {
          continue;
        }
        parts.push({
          name: partName,
          type: typeof source[partName],
        });
      }
    }
    parts.sort(function (a, b) {
      return a.name < b.name ? -1 : 1;
    });

    var template =
      "<div><span class=customPart>{name}</span>" +
      "<button type=button class=button>Add</button>" +
      '<span class="customPartSample part_{type}" data-part="#{name}*"></span></div>';
    var html = template.filledWithEach(parts).replace(/\#/g, "{").replace(/\*/g, "}");
    dom("#partsList").html(html);
    setTimeout(function () {
      showForCurrentDate();
    }, 0);
  }
  function showForCurrentDate() {
    dom("#partsList .customPartSample, .customFormats .customSample").each(function (i, el) {
      var span = dom(el);
      var part = span.data("part");
      span.html(part.filledWith(_di));
    });
    updateActive();
    updateFirstPageSamples();
    updateDefaultDropdowns();
  }
  function inputChanged() {
    updateActive();
  }
  function updateActive() {
    var rawSource = dom("#customBuilderInput");
    var rawText = rawSource.val();
    _nextFilledWithEach_UsesExactMatchOnly = true;
    var converted = rawText.filledWith(_di);
    _nextFilledWithEach_UsesExactMatchOnly = false;
    var echo = dom("#customBuilderEcho");
    echo.html(converted || "&nbsp;");
    var hasError = converted.search(/{/) !== -1 || converted.search(/}/) !== -1;
    rawSource.toggleClass("hasError", hasError);
    updateEditButtons();
  }
  function addPart(ev) {
    var btn = dom(ev.target);
    var template = btn.next().data("part");
    var input = dom("#customBuilderInput");
    var rawInput = input[0];
    var startPos = rawInput.selectionStart;
    var endPos = rawInput.selectionEnd;
    if (endPos === rawInput.value.length && endPos > 0) {
      template = " ".concat(template); // if at the end of the input, add a space
    }
    var before = rawInput.value.substring(0, startPos);
    rawInput.value = before + template + rawInput.value.substring(endPos, rawInput.value.length);
    input.focus().trigger("change");
    rawInput.selectionStart = rawInput.selectionEnd = startPos + template.length;
  }
  function saveEdits() {
    var editInput = dom("#customBuilderInput");
    var value = editInput.val();
    if (!value && !_currentEditId) {
      return;
    }
    var data = {
      f: value,
      checked: _currentUseForSample ? "checked" : "",
    };
    var templateDiv = getCustomSample();
    _nextFilledWithEach_UsesExactMatchOnly = true;
    var newDiv = dom(templateDiv.filledWith(data));
    _nextFilledWithEach_UsesExactMatchOnly = false;
    var sample = newDiv.find(".customSample");
    sample.html(data.f.filledWith(_di));
    if (!_currentEditId) {
      newDiv.addClass("inEdit");
      dom(".customFormats").append(newDiv);
      _currentEditId = renumberSamples();
    } else {
      var id = "customFormat_".concat(_currentEditId);
      newDiv.attr("id", id);
      dom("#".concat(id)).replaceWith(newDiv);
    }
    saveFormats();
    updateEditButtons();
  }
  function renumberSamples() {
    var lastNum = 0;
    dom(".customFormats .customFormatDiv").each(function (i, el) {
      lastNum = 1 + i;
      el.id = "customFormat_".concat(lastNum);
    });
    return lastNum;
  }
  function deleteSample() {
    var div = dom("#customFormat_".concat(_currentEditId));
    div.remove();
    cancelEditing();
    saveFormats();
  }
  function copySample(ev) {
    var btn = dom(ev.target);
    var div = btn.closest(".customFormatDiv");
    var format = div.find(".customFormat").html();
    var text = div.find(".customSample").html();
    // dom("#sampleCopy").val(text).focus().select();
    // document.execCommand("copy");
    // console.log("copying", text);
    navigator.clipboard.writeText(text).catch((error) => {
      console.warn("Copy failed", error);
    });

    btn.text(getMessage("copied"));
    setTimeout(function () {
      btn.text(getMessage("customBtnCopy"));
    }, 1000);
  }
  function editSample(ev) {
    var btn = dom(ev.target);
    var div = btn.closest(".customFormatDiv");
    dom(".customFormats .customFormatDiv").removeClass("inEdit");
    div.addClass("inEdit");
    // remember setting while editing
    _currentEditId = +div.attr("id").split("_")[1];
    _currentUseForSample = div.find(".customIsSample input").is(":checked");
    dom("#customBuilderInput").val(div.find(".customFormat").html()).trigger("change");
    updateEditButtons();
  }
  function loadCustom(ev) {
    cancelEditing();
    var btn = dom(ev.target);
    dom("#customBuilderInput").val(btn.data("format")).trigger("change");
    updateEditButtons();
  }
  function updateEditButtons() {
    var notEditing = !_currentEditId;
    var notEditingAndBlank = notEditing && dom("#customBuilderInput").val() === "";
    dom("#btnCustomBuilderSave").prop("disabled", notEditingAndBlank);
    dom("#btnCustomBuilderDelete").prop("disabled", notEditing);
    dom("#btnCustomBuilderCancel").prop("disabled", notEditingAndBlank);
    dom(".customDefinedTitleDiv").toggleClass("show", dom(".customFormats .customFormatDiv").length > 0);
  }
  function cancelEditing() {
    dom(".customFormats .customFormatDiv").removeClass("inEdit");
    _currentEditId = 0;
    _currentUseForSample = false;
    dom("#customBuilderInput").val("").removeClass("hasError");
    dom("#customBuilderEcho").html("&nbsp;");
    updateEditButtons();
  }
  function addFromFirstPage(letter, format) {
    var button = '<button type=button class="button btnLoadCustom" data-format="'.concat(format, '">').concat(letter, "</button>");
    dom(".customLettersFromFirstPage").append(button);
    // if (!_samplesAddedToFirstPage) {
    _itemsForDefaultSelects.push({
      letter: letter,
      format: format,
    });
    // }
  }
  function clearFromFirstPage() {
    dom(".customLettersFromFirstPage").html("");
  }
  function updateFirstPageSamples(forceRefresh) {
    if (!forceRefresh) {
      forceRefresh = null;
    }
    if (!_samplesAddedToFirstPage || forceRefresh) {
      addSamplesToFirstPage();
    }
    dom("#sampleList2 span").each(function (i, el) {
      var span = dom(el);
      span.html(span.data("template").filledWith(_di));
    });
  }
  function addSamplesToFirstPage() {
    var selected = [];
    var nextItemNumber = 1 + dom("#sampleList1 > div").length;
    if (nextItemNumber === 1) {
      addSamples(_di);
      _samplesAddedToFirstPage = true;
      return;
    }
    dom(".customFormats .customFormatDiv").each(function (i, el) {
      var div = dom(el);
      var span = div.find(".customIsSample span");
      var checked = div.find(".customIsSample input").is(":checked");
      if (nextItemNumber > 26) {
        div.find(".customIsSample input").prop("checked", false);
        checked = false;
      }
      if (!checked) {
        span.html("");
        return;
      }
      var letter = String.fromCharCode(64 + nextItemNumber);
      span.html(letter);
      selected.push({
        currentNote: "",
        letter: letter,
        tooltip: getMessage("pressKeyOrClick", letter),
        template: div.find(".customFormat").text(),
      });
      nextItemNumber++;
    });
    _nextFilledWithEach_UsesExactMatchOnly = true;
    var host = dom("#samples").find("#sampleList2");
    host.html(
      (
        '<div><button title="{tooltip}"' +
        ' type=button data-letter={letter} id="key{letter}">{letter}{currentNote}</button>' +
        ' <span data-template="{template}"></span></div>'
      ).filledWithEach(selected)
    );
    host.toggleClass("hasSamples", selected.length > 0);
    if (!_samplesAddedToFirstPage) {
      fillSelectForDefaults();
    }
    _samplesAddedToFirstPage = true;
  }
  function saveFormats() {
    var formats = [];
    dom(".customFormats .customFormatDiv").each(function (i, el) {
      var div = dom(el);
      formats.push({
        f: div.find(".customFormat").text(),
        s: div.find(".customIsSample input").is(":checked"),
      });
    });
    dom(".customDefinedTitleDiv").toggleClass("show", formats.length > 0);
    tracker.sendEvent("modifiedSampleFormats", formats);
    putInStorageSyncAsync(syncStorageKey.customFormats, formats);
    common.customFormats = formats;
    updateFirstPageSamples(true);
    fillSelectForDefaults();
  }

  function getCustomSample() {
    return dom("#customSampleTemplate").html().replace('data-x=""', "{checked}");
  }

  function recallSettings(formats) {
    var formats2 = [];
    if (typeof formats === "string") {
      formats2 = JSON.parse(formats);
    } else {
      formats2 = formats || common.customFormats;
    }
    if (formats2?.length) {
      formats2.forEach((el) => {
        el.checked = el.s ? "checked" : "";
        //log(el);
      });
      var templateDiv = getCustomSample();
      _nextFilledWithEach_UsesExactMatchOnly = true;
      var result = templateDiv.filledWithEach(formats2);
      _nextFilledWithEach_UsesExactMatchOnly = false;
      dom(".customFormats").html(result);
      setTimeout(function () {
        addSamplesToFirstPage();
        showForCurrentDate();
      }, 0);
      renumberSamples();
      updateEditButtons();
    }
  }
  function isSampleChanged() {
    saveFormats();
    updateEditButtons();
  }
  function attachHandlers() {
    dom("#customBuilderInput").on("change keyup paste", inputChanged);
    dom("#partsList").on("click", "button", addPart);
    dom(".customFormats").on("click", ".btnCopy", copySample);
    dom(".customFormats").on("click", ".btnEdit", editSample);
    dom(".customFormats").on("change", ".cbIsSample", isSampleChanged);
    dom("#pageCustom").on("click", ".btnLoadCustom", loadCustom);
    dom("#btnCustomBuilderSave").on("click", saveEdits);
    dom("#btnCustomBuilderCancel").on("click", cancelEditing);
    dom("#btnCustomBuilderDelete").on("click", deleteSample);
    dom("#customLoadTopDay").on("change", saveTopDayFormat);
    dom("#customLoadToolTip1").on("change", saveTopToolTipFormat1);
    dom("#customLoadToolTip2").on("change", saveTopToolTipFormat2);
  }
  function fillSelectForDefaults() {
    // each item in list is:  letter:'A',format:'{format}'
    fillSelectDefault("customLoadToolTip1", common.formatToolTip1, getMessage("formatIconToolTip"));
    fillSelectDefault("customLoadToolTip2", common.formatToolTip2, getMessage("nearestSunset"));
    fillSelectDefault("customLoadTopDay", common.formatTopDay, getMessage("bTopDayDisplay"));
    updateDefaultDropdowns();
  }
  function fillSelectDefault(id, value, message) {
    var defaultFormat = message;
    var defaultFound = false;
    var optionsHtml = ['<optgroup label="{0}">'.filledWith(getMessage("standardFormats"))];
    _itemsForDefaultSelects.forEach((el) => {
      var format = el.format;
      var isDefault = false;
      if (format === defaultFormat) {
        defaultFound = true;
        isDefault = true;
      }
      optionsHtml.push(
        '<option value="'
          .concat(format.replace(/"/g, "&quot;"), '" data-prefix="')
          .concat(isDefault ? getMessage("defaultFormat") : "")
          .concat(el.letter, ' - " data-format="')
          .concat(format, '"></option>')
      );
    });
    optionsHtml.push("</optgroup>");
    // add local custom formats
    var formats = common.customFormats;
    if (formats?.length > 0) {
      optionsHtml.push('<optgroup label="{0}">'.filledWith(getMessage("customFormats")));
      formats.forEach((el, i) => {
        var format = el.f;
        optionsHtml.push(
          '<option value="'
            .concat(format.replace(/"/g, "&quot;"), '" data-prefix="')
            .concat(i + 1, ' - " data-format="')
            .concat(format, '"></option>')
        );
      });
      optionsHtml.push("</optgroup>");
    }
    // fill select
    var ddl = dom("#".concat(id)).html(
      (defaultFound ? "" : '<option value="'.concat(defaultFormat, '" data-prefix="Default - " data-format="').concat(defaultFormat, '"></option>')) +
        optionsHtml.join("")
    );
    ddl.val(value);
    if (!ddl.val()) {
      ddl.val(defaultFormat);
    }
  }
  function saveTopToolTipFormat1(ev) {
    const value = dom(ev.target).find("option:selected").data("format");
    common.formatToolTip1 = value;
    showIcon();
    putInStorageSyncAsync(syncStorageKey.formatToolTip1, value);
  }
  function saveTopToolTipFormat2(ev) {
    const value = dom(ev.target).find("option:selected").data("format");
    common.formatToolTip2 = value;
    showIcon();
    putInStorageSyncAsync(syncStorageKey.formatToolTip2, value);
  }
  function saveTopDayFormat(ev) {
    const value = dom(ev.target).find("option:selected").data("format");
    putInStorageSyncAsync(syncStorageKey.formatTopDay, value);
    common.formatTopDay = value;
    showInfo();
  }
  function updateDefaultDropdowns() {
    dom(".customLoadDefaults option").each(function (i, el) {
      var option = dom(el);
      option.html(option.data("prefix") + option.data("format").filledWith(_di));
    });
  }
  function startup() {
    recallSettings(); // do local storage quickly... let sync storage overwrite later
    preparePartsList();
    attachHandlers();
    dom(".customSelect").html(getMessage("customSelectForFrontPage").filledWith(getMessage("pick_pageDay")));
  }

  startup();

  return {
    updateDate: showForCurrentDate,
    updateFirstPage: updateFirstPageSamples,
    clearFromFirstPage: clearFromFirstPage,
    addFromFirstPage: addFromFirstPage,
  };
};
