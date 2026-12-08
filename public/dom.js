// Small stand-in for the jQuery calls this extension actually makes.
// Everything here is a DOM API (querySelector, classList, addEventListener, dataset).
"use strict";

const displaySaved = new WeakMap();
const dataStore = new WeakMap();
const listenerStore = new WeakMap();

const defaultDisplay = {
  A: "inline",
  BUTTON: "inline-block",
  IFRAME: "inline",
  IMG: "inline",
  INPUT: "inline-block",
  LABEL: "inline",
  LI: "list-item",
  SELECT: "inline-block",
  SPAN: "inline",
  TABLE: "table",
  TBODY: "table-row-group",
  TD: "table-cell",
  TEXTAREA: "inline-block",
  TH: "table-cell",
  THEAD: "table-header-group",
  TR: "table-row",
};

class DomList extends Array {
  constructor(nodes) {
    super();
    if (nodes) {
      for (const node of nodes) {
        if (node) this.push(node);
      }
    }
  }

  get jquery() {
    return "dom";
  }

  get() {
    return Array.from(this);
  }

  each(fn) {
    for (let i = 0; i < this.length; i++) {
      if (fn.call(this[i], i, this[i]) === false) break;
    }
    return this;
  }

  find(selector) {
    const found = [];
    const seen = new Set();
    for (const el of this) {
      if (!el.querySelectorAll) continue;
      for (const node of queryAll(el, selector)) {
        if (!seen.has(node)) {
          seen.add(node);
          found.push(node);
        }
      }
    }
    return new DomList(found);
  }

  filter(arg) {
    const kept = [];
    for (let i = 0; i < this.length; i++) {
      const el = this[i];
      const ok = typeof arg === "function" ? arg.call(el, i, el) : matches(el, arg);
      if (ok) kept.push(el);
    }
    return new DomList(kept);
  }

  not(arg) {
    if (typeof arg === "string") {
      return new DomList(Array.from(this).filter((el) => !matches(el, arg)));
    }
    const set = new Set(arg instanceof DomList ? arg : arg && arg.nodeType ? [arg] : []);
    return new DomList(Array.from(this).filter((el) => !set.has(el)));
  }

  eq(index) {
    const n = index < 0 ? this.length + index : index;
    return this[n] ? new DomList([this[n]]) : new DomList();
  }

  is(selector) {
    for (let i = 0; i < this.length; i++) {
      const el = this[i];
      const ok = typeof selector === "function" ? selector.call(el, i, el) : matches(el, selector);
      if (ok) return true;
    }
    return false;
  }

  closest(selector) {
    const out = [];
    const seen = new Set();
    for (const start of this) {
      let cur = start.nodeType === 1 ? start : start.parentElement;
      while (cur) {
        if (matches(cur, selector)) {
          if (!seen.has(cur)) {
            seen.add(cur);
            out.push(cur);
          }
          break;
        }
        cur = cur.parentElement;
      }
    }
    return new DomList(out);
  }

  parent() {
    const out = [];
    const seen = new Set();
    for (const el of this) {
      const parent = el.parentElement;
      if (parent && !seen.has(parent)) {
        seen.add(parent);
        out.push(parent);
      }
    }
    return new DomList(out);
  }

  children(selector) {
    const out = [];
    for (const el of this) {
      for (const child of el.children || []) {
        if (!selector || matches(child, selector)) out.push(child);
      }
    }
    return new DomList(out);
  }

  next(selector) {
    const out = [];
    for (const el of this) {
      const sibling = el.nextElementSibling;
      if (sibling && (!selector || matches(sibling, selector))) out.push(sibling);
    }
    return new DomList(out);
  }

  addClass(name) {
    const names = classNames(name);
    if (!names.length) return this;
    for (const el of this) el.classList.add(...names);
    return this;
  }

  removeClass(name) {
    for (const el of this) {
      if (name == null) {
        el.classList.remove(...Array.from(el.classList));
      } else {
        const names = classNames(name);
        if (names.length) el.classList.remove(...names);
      }
    }
    return this;
  }

  toggleClass(name, state) {
    const names = classNames(name);
    for (const el of this) {
      for (const n of names) {
        if (state === undefined) el.classList.toggle(n);
        else el.classList.toggle(n, !!state);
      }
    }
    return this;
  }

  hasClass(name) {
    return Array.from(this).some((el) => el.classList.contains(name));
  }

  attr(name, value) {
    if (name && typeof name === "object") {
      for (const [key, val] of Object.entries(name)) this.attr(key, val);
      return this;
    }
    if (arguments.length === 1) {
      if (!this[0] || !this[0].getAttribute) return undefined;
      const found = this[0].getAttribute(name);
      return found == null ? undefined : found;
    }
    for (const el of this) {
      if (!el.setAttribute) continue;
      if (value == null) el.removeAttribute(name);
      else el.setAttribute(name, String(value));
    }
    return this;
  }

  removeAttr(name) {
    for (const el of this) el.removeAttribute?.(name);
    return this;
  }

  prop(name, value) {
    if (arguments.length === 1) return this[0] ? this[0][name] : undefined;
    for (const el of this) el[name] = value;
    return this;
  }

  val(value) {
    if (arguments.length === 0) {
      const el = this[0];
      if (!el) return undefined;
      if (el.tagName === "SELECT" && el.multiple) {
        return Array.from(el.selectedOptions).map((option) => option.value);
      }
      return "value" in el ? el.value : undefined;
    }
    for (const el of this) {
      if (el.tagName === "SELECT" && el.multiple && Array.isArray(value)) {
        const wanted = new Set(value.map(String));
        for (const option of el.options) option.selected = wanted.has(option.value);
      } else if ("value" in el) {
        el.value = value == null ? "" : String(value);
      }
    }
    return this;
  }

  html(value) {
    if (arguments.length === 0) return this[0] ? this[0].innerHTML : undefined;
    const html = value == null ? "" : String(value);
    for (const el of this) el.innerHTML = html;
    return this;
  }

  text(value) {
    if (arguments.length === 0) {
      return Array.from(this)
        .map((el) => el.textContent || "")
        .join("");
    }
    const text = value == null ? "" : String(value);
    for (const el of this) el.textContent = text;
    return this;
  }

  empty() {
    for (const el of this) el.innerHTML = "";
    return this;
  }

  append(content) {
    const parents = Array.from(this);
    if (!parents.length) return this;
    const nodes = materialize(content);
    parents.forEach((el, index) => {
      const use = index === parents.length - 1 ? nodes : nodes.map((node) => node.cloneNode(true));
      for (const node of use) el.appendChild(node);
    });
    return this;
  }

  replaceWith(content) {
    const targets = Array.from(this);
    if (!targets.length) return this;
    const nodes = materialize(content);
    targets.forEach((el, index) => {
      const parent = el.parentNode;
      if (!parent) return;
      const use = index === targets.length - 1 ? nodes : nodes.map((node) => node.cloneNode(true));
      for (const node of use) parent.insertBefore(node, el);
      el.remove();
    });
    return this;
  }

  remove() {
    for (const el of Array.from(this)) el.remove();
    return this;
  }

  css(prop, value) {
    if (typeof prop === "string" && arguments.length === 1) {
      return this[0] ? getComputedStyle(this[0])[prop] : undefined;
    }
    const styles = typeof prop === "object" ? prop : { [prop]: value };
    for (const el of this) {
      if (!el.style) continue;
      for (const [key, val] of Object.entries(styles)) {
        el.style[key] = val == null ? "" : String(val);
      }
    }
    return this;
  }

  show() {
    // Record first, then apply, so a parent hidden in this set does not
    // make its children look display:none while we are still measuring.
    const plans = [];
    for (const el of this) {
      if (!el.style || getComputedStyle(el).display !== "none") continue;
      const saved = displaySaved.get(el);
      plans.push(saved && saved !== "none" ? saved : "");
    }
    let i = 0;
    for (const el of this) {
      if (!el.style || getComputedStyle(el).display !== "none") continue;
      el.style.display = plans[i++];
    }
    for (const el of this) {
      if (!el.style) continue;
      if (getComputedStyle(el).display === "none") {
        el.style.display = defaultDisplay[el.tagName] || "block";
      }
    }
    return this;
  }

  hide() {
    const saved = [];
    for (const el of this) {
      if (!el.style) {
        saved.push(null);
        continue;
      }
      const shown = getComputedStyle(el).display;
      saved.push(shown !== "none" ? shown : null);
    }
    let i = 0;
    for (const el of this) {
      const previous = saved[i++];
      if (!el.style) continue;
      if (previous) displaySaved.set(el, previous);
      el.style.display = "none";
    }
    return this;
  }

  toggle(state) {
    if (arguments.length) return state ? this.show() : this.hide();
    const shown = [];
    const hidden = [];
    for (const el of this) (isVisible(el) ? shown : hidden).push(el);
    new DomList(hidden).show();
    new DomList(shown).hide();
    return this;
  }

  fadeIn() {
    this.show();
    for (const el of this) {
      if (el.animate) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: "linear" });
    }
    return this;
  }

  change(handler) {
    if (typeof handler === "function") return this.on("change", handler);
    return this.trigger("change");
  }

  data(key, value) {
    if (arguments.length === 1) return this[0] ? readData(this[0], key) : undefined;
    for (const el of this) dataBucket(el).set(key, value);
    return this;
  }

  on(types, selector, handler) {
    if (typeof selector !== "string") {
      handler = selector;
      selector = null;
    }
    // Split on whitespace only. "change, click" stays ["change,", "click"],
    // which is what the old jQuery binding did.
    const typeList = String(types).trim().split(/\s+/).filter(Boolean);
    for (const el of this) {
      for (const type of typeList) {
        const wrapper = (event) => dispatch(el, selector, handler, event);
        el.addEventListener(type, wrapper);
        remember(el, type, handler, selector, wrapper);
      }
    }
    return this;
  }

  off(types, handler) {
    const typeList = String(types).trim().split(/\s+/).filter(Boolean);
    for (const el of this) {
      const kept = [];
      for (const rec of listenerStore.get(el) || []) {
        if (typeList.includes(rec.type) && rec.handler === handler) {
          el.removeEventListener(rec.type, rec.wrapper);
        } else {
          kept.push(rec);
        }
      }
      listenerStore.set(el, kept);
    }
    return this;
  }

  click(handler) {
    if (typeof handler === "function") return this.on("click", handler);
    for (const el of this) el.click?.();
    return this;
  }

  trigger(type) {
    for (const el of this) {
      if (type === "click") el.click?.();
      else if (type === "focus") el.focus?.();
      else if (type === "blur") el.blur?.();
      else el.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
    }
    return this;
  }

  focus() {
    this[0]?.focus?.();
    return this;
  }

  blur() {
    for (const el of this) el.blur?.();
    return this;
  }
}

function classNames(name) {
  return String(name || "")
    .split(/\s+/)
    .filter(Boolean);
}

function isVisible(el) {
  if (!el || el.nodeType !== 1) return false;
  if (el.type === "hidden") return false;
  return el.getClientRects().length > 0;
}

function dataAttrName(key) {
  return `data-${String(key).replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`)}`;
}

function parseData(raw) {
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (raw === "null") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function dataBucket(el) {
  let bucket = dataStore.get(el);
  if (!bucket) {
    bucket = new Map();
    dataStore.set(el, bucket);
  }
  return bucket;
}

function readData(el, key) {
  const bucket = dataStore.get(el);
  if (bucket && bucket.has(key)) return bucket.get(key);
  if (!el.getAttribute) return undefined;
  const raw = el.getAttribute(dataAttrName(key));
  if (raw == null) return undefined;
  const parsed = parseData(raw);
  dataBucket(el).set(key, parsed);
  return parsed;
}

function remember(el, type, handler, selector, wrapper) {
  const list = listenerStore.get(el) || [];
  list.push({ type, handler, selector, wrapper });
  listenerStore.set(el, list);
}

function dispatch(el, selector, handler, event) {
  if (!selector) {
    handler.call(el, event);
    return;
  }
  const origin = event.target;
  let cur = origin && origin.nodeType === 1 ? origin : origin?.parentElement;
  let match = null;
  while (cur && cur !== el) {
    if (matches(cur, selector)) {
      match = cur;
      break;
    }
    cur = cur.parentElement;
  }
  if (!match) return;
  const proxied = new Proxy(event, {
    get(target, prop) {
      if (prop === "currentTarget") return match;
      const value = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  handler.call(match, proxied);
}

function splitSelectors(selector) {
  const parts = [];
  let current = "";
  let depth = 0;
  let quote = "";
  for (const ch of String(selector)) {
    if (quote) {
      current += ch;
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === "[" || ch === "(") depth++;
    else if (ch === "]" || ch === ")") depth--;
    else if (ch === "," && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function matches(el, selector) {
  if (!el || el.nodeType !== 1) return false;
  const parts = splitSelectors(selector);
  if (parts.length > 1) return parts.some((part) => matches(el, part));
  let sel = parts[0] || "";
  if (sel.includes(":visible")) {
    if (!isVisible(el)) return false;
    sel = sel.replace(/:visible/g, "").trim();
  }
  if (sel.includes(":hidden")) {
    if (isVisible(el)) return false;
    sel = sel.replace(/:hidden/g, "").trim();
  }
  if (sel.includes(":input")) {
    if (!/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName)) return false;
    sel = sel.replace(/:input/g, "").trim();
  }
  sel = sel
    .replace(/:selected\b/g, ":checked")
    .replace(/:radio\b/g, '[type="radio"]')
    .replace(/:checkbox\b/g, '[type="checkbox"]')
    .replace(/:text\b/g, '[type="text"]')
    .trim();
  if (!sel) return true;
  try {
    return el.matches(sel);
  } catch {
    return false;
  }
}

const formTags = ["input", "textarea", "select", "button"];

// :input is not a CSS pseudo. A trailing combinator ("div :input") means
// those descendants; a compound ("div:input") means the same element.
function selectorsFor(spec) {
  const inputAt = spec.search(/:input\b/);
  if (inputAt === -1) return { selectors: [spec], filterForm: false };
  const before = spec.slice(0, inputAt);
  const after = spec.slice(inputAt).replace(/:input\b/g, "");
  const head = `${before}${after}`.replace(/\s+/g, " ").trim();
  if (!head) return { selectors: formTags, filterForm: false };
  if (!before.trim() || /\s$/.test(before)) {
    const prefix = before.trim();
    return {
      selectors: formTags.map((tag) => (prefix ? `${prefix} ${tag}${after}` : `${tag}${after}`)),
      filterForm: false,
    };
  }
  return { selectors: [head], filterForm: true };
}

function queryAll(root, selector) {
  const out = [];
  const seen = new Set();
  for (const part of splitSelectors(selector)) {
    let spec = part;
    let visibleOnly = false;
    if (spec.includes(":visible")) {
      visibleOnly = true;
      spec = spec.replace(/:visible/g, "");
    }
    spec = spec
      .replace(/:selected\b/g, ":checked")
      .replace(/:radio\b/g, '[type="radio"]')
      .replace(/:checkbox\b/g, '[type="checkbox"]')
      .replace(/:text\b/g, '[type="text"]');
    const { selectors, filterForm } = selectorsFor(spec);
    for (const sel of selectors) {
      const cleaned = sel.replace(/\s+/g, " ").trim();
      if (!cleaned) continue;
      for (const node of root.querySelectorAll(cleaned)) {
        if (filterForm && !formTags.includes(node.tagName.toLowerCase())) continue;
        if (visibleOnly && !isVisible(node)) continue;
        if (!seen.has(node)) {
          seen.add(node);
          out.push(node);
        }
      }
    }
  }
  return out;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object") return false;
  if (value.nodeType || Array.isArray(value) || value instanceof DomList) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function parseMarkup(html) {
  const trimmed = html.trim();
  if (/^<svg[\s>]/i.test(trimmed)) {
    const doc = new DOMParser().parseFromString(trimmed, "image/svg+xml");
    const root = doc.documentElement;
    if (root && root.localName !== "parsererror") return [document.importNode(root, true)];
  }
  const template = document.createElement("template");
  template.innerHTML = trimmed;
  return Array.from(template.content.childNodes).filter((node) => node.nodeType === 1);
}

function materialize(content) {
  if (content == null) return [];
  if (typeof content === "string") return parseMarkup(content);
  if (content instanceof DomList) return Array.from(content);
  if (content.nodeType) return [content];
  if (Array.isArray(content)) return content.flatMap(materialize);
  return [];
}

function dom(arg, context) {
  if (typeof arg === "function") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => arg(dom), { once: true });
    } else {
      queueMicrotask(() => arg(dom));
    }
    return new DomList([document]);
  }
  if (arg == null || arg === "") return new DomList();
  if (arg instanceof DomList) return new DomList(arg);
  if (arg.nodeType || arg === window) return new DomList([arg]);
  if (typeof arg === "string") {
    const trimmed = arg.trim();
    if (trimmed.startsWith("<")) {
      const nodes = parseMarkup(trimmed);
      if (isPlainObject(context)) {
        for (const node of nodes) applyProps(node, context);
      }
      return new DomList(nodes);
    }
    if (typeof context === "string") return dom(context).find(arg);
    if (context instanceof DomList) return context.find(arg);
    if (context && context.nodeType) return new DomList(queryAll(context, arg));
    return new DomList(queryAll(document, arg));
  }
  if (Array.isArray(arg) || (typeof arg.length === "number" && arg !== window)) {
    return new DomList(Array.from(arg).filter((node) => node && node.nodeType));
  }
  return new DomList();
}

function applyProps(el, props) {
  for (const [key, value] of Object.entries(props)) {
    if (key === "text") el.textContent = value == null ? "" : String(value);
    else if (key === "html") el.innerHTML = value == null ? "" : String(value);
    else if (key === "class") el.setAttribute("class", value == null ? "" : String(value));
    else if (value == null) el.removeAttribute(key);
    else el.setAttribute(key, String(value));
  }
}

dom.each = function each(list, fn) {
  if (list == null) return list;
  if (typeof list.length === "number") {
    for (let i = 0; i < list.length; i++) {
      if (fn.call(list[i], i, list[i]) === false) break;
    }
    return list;
  }
  for (const key of Object.keys(list)) {
    if (fn.call(list[key], key, list[key]) === false) break;
  }
  return list;
};

dom.map = function map(list, fn) {
  const out = [];
  const items = list == null ? [] : Array.from(list);
  items.forEach((value, index) => {
    const mapped = fn(value, index);
    if (mapped == null) return;
    if (Array.isArray(mapped)) out.push(...mapped);
    else out.push(mapped);
  });
  return out;
};

dom.trim = function trim(value) {
  return value == null ? "" : String(value).trim();
};
