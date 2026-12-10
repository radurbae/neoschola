/* NeoSchola landing page — ID/EN language runtime.
 *
 * The page has no build step, so English copy lives in i18n-en.js keyed by the
 * Indonesian source string. This runtime swaps text on load, on every switch,
 * and on every DOM update the page scripts make, which keeps the interactive
 * simulations (portal preview, role sandboxes, calculator, FAQ, form) in sync
 * without rewriting their render code.
 */
(function () {
  "use strict";

  var STORAGE_KEY = "neoschola.landing.lang";
  var HTML_LANG = { id: "id-ID", en: "en" };
  var OG_LOCALE = { id: "id_ID", en: "en_US" };
  var TEXT_ATTRS = ["aria-label", "title", "placeholder", "alt", "data-default-label"];
  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CODE: 1, PRE: 1 };
  var LETTER_RE = /[A-Za-z]/;
  var EDGE_RE = /^(\s*)([\s\S]*?)(\s*)$/;
  var HEAD_META = [
    'meta[name="description"]',
    'meta[property="og:title"]',
    'meta[property="og:description"]',
    'meta[property="og:image:alt"]',
    'meta[name="twitter:title"]',
    'meta[name="twitter:description"]',
    'meta[name="twitter:image:alt"]'
  ];

  var lang = "id";
  var textState = new WeakMap();
  var headState = null;
  var documentTitle = "";
  var ready = false;

  var dict = window.NS_EN || {};
  var rules = window.NS_EN_RULES || [];

  function readStored() {
    try {
      return window.localStorage.getItem(STORAGE_KEY);
    } catch (err) {
      return null;
    }
  }

  function store(next) {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch (err) {
      /* private mode: keep the switch for this page view only */
    }
  }

  function translation(value) {
    var exact = dict[value];
    if (typeof exact === "string") return exact;

    var trimmed = value.trim();
    if (trimmed !== value) {
      exact = dict[trimmed];
      if (typeof exact === "string") return exact;
    }
    if (!trimmed) return value;

    for (var i = 0; i < rules.length; i++) {
      var rule = rules[i];
      var match = trimmed.match(rule[0]);
      if (!match) continue;
      var out = typeof rule[1] === "function" ? rule[1](match) : trimmed.replace(rule[0], rule[1]);
      if (typeof out === "string") return out;
    }
    return value;
  }

  // Public helper for strings that never reach a text node (WhatsApp links,
  // clipboard payloads, form values).
  function t(value) {
    if (lang !== "en" || typeof value !== "string" || !value) return value;
    return translation(value);
  }

  function translateText(node) {
    var raw = node.nodeValue;
    if (!raw || !LETTER_RE.test(raw)) return;
    var parent = node.parentNode;
    if (!parent || SKIP_TAGS[parent.nodeName]) return;
    if (!raw.trim()) return;

    var state = textState.get(node);
    if (!state || raw !== state.last) {
      state = { orig: raw, last: null };
      textState.set(node, state);
    }

    var out = state.orig;
    if (lang === "en") {
      var parts = EDGE_RE.exec(state.orig);
      if (parts) {
        var translated = translation(parts[2]);
        if (translated !== parts[2]) out = parts[1] + translated + parts[3];
      }
    }

    if (raw !== out) node.nodeValue = out;
    state.last = out;
  }

  function translateAttr(el, name) {
    var value = el.getAttribute(name);
    if (value == null || !LETTER_RE.test(value)) return;

    var bucket = el.__nsAttrs || (el.__nsAttrs = {});
    var state = bucket[name];
    if (!state || value !== state.last) {
      state = bucket[name] = { orig: value, last: null };
    }

    var out = lang === "en" ? translation(state.orig) : state.orig;
    if (value !== out) el.setAttribute(name, out);
    state.last = out;
  }

  function translateElement(el) {
    for (var i = 0; i < TEXT_ATTRS.length; i++) {
      if (el.hasAttribute(TEXT_ATTRS[i])) translateAttr(el, TEXT_ATTRS[i]);
    }
  }

  function translateTree(root) {
    if (!root) return;
    if (root.nodeType === 3) {
      translateText(root);
      return;
    }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;

    if (root.nodeType === 1) {
      translateElement(root);
      if (SKIP_TAGS[root.nodeName]) return;
    }
    var doc = root.nodeType === 9 ? root : root.ownerDocument;
    if (!doc) return;
    var walker = doc.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (node.nodeType === 3) {
          var parent = node.parentNode;
          return parent && SKIP_TAGS[parent.nodeName] ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
        }
        if (node.nodeName === "SCRIPT" || node.nodeName === "STYLE") return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    var node = walker.nextNode();
    while (node) {
      if (node.nodeType === 1) translateElement(node);
      else translateText(node);
      node = walker.nextNode();
    }
  }

  function captureHead() {
    var entries = [];
    for (var i = 0; i < HEAD_META.length; i++) {
      var el = document.querySelector(HEAD_META[i]);
      if (el) entries.push({ el: el, orig: el.getAttribute("content") || "" });
    }
    headState = entries;
    documentTitle = document.title;
  }

  function applyHead() {
    if (!headState) captureHead();

    document.documentElement.lang = HTML_LANG[lang] || lang;
    document.documentElement.setAttribute("data-ns-lang", lang);

    var ogLocale = document.querySelector('meta[property="og:locale"]');
    if (ogLocale) ogLocale.setAttribute("content", OG_LOCALE[lang] || OG_LOCALE.id);

    document.title = lang === "en" ? translation(documentTitle) : documentTitle;

    for (var i = 0; i < headState.length; i++) {
      var entry = headState[i];
      entry.el.setAttribute("content", lang === "en" ? translation(entry.orig) : entry.orig);
    }
  }

  function syncSwitcher() {
    var options = document.querySelectorAll("[data-lang-option]");
    for (var i = 0; i < options.length; i++) {
      var isActive = options[i].getAttribute("data-lang-option") === lang;
      options[i].classList.toggle("is-active", isActive);
      options[i].setAttribute("aria-pressed", isActive ? "true" : "false");
    }
  }

  function setLang(next, options) {
    var wanted = next === "en" ? "en" : "id";
    var changed = wanted !== lang;
    lang = wanted;
    store(lang);
    applyHead();
    if (document.body) translateTree(document.body);
    syncSwitcher();

    if (changed && !(options && options.silent)) {
      document.dispatchEvent(new CustomEvent("neoschola:langchange", { detail: { lang: lang } }));
    }
  }

  function observe() {
    if (!document.body || typeof MutationObserver === "undefined") return;

    var observer = new MutationObserver(function (records) {
      if (!ready) return;
      for (var i = 0; i < records.length; i++) {
        var record = records[i];
        if (record.type === "characterData") {
          translateText(record.target);
        } else if (record.type === "attributes") {
          translateAttr(record.target, record.attributeName);
        } else if (record.type === "childList") {
          for (var j = 0; j < record.addedNodes.length; j++) translateTree(record.addedNodes[j]);
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: TEXT_ATTRS
    });
  }

  function boot() {
    dict = window.NS_EN || {};
    rules = window.NS_EN_RULES || [];
    var saved = readStored();
    lang = saved === "en" ? "en" : "id";
    captureHead();
    applyHead();
    if (document.body) translateTree(document.body);
    syncSwitcher();
    ready = true;
    document.documentElement.removeAttribute("data-ns-booting");
  }

  document.addEventListener("click", function (event) {
    var target = event.target;
    while (target && target !== document) {
      if (target.nodeType === 1 && target.hasAttribute("data-lang-option")) {
        event.preventDefault();
        setLang(target.getAttribute("data-lang-option"));
        return;
      }
      target = target.parentNode;
    }
  });

  window.NS_I18N = {
    t: t,
    setLang: function (next) {
      setLang(next);
    },
    get lang() {
      return lang;
    },
    refresh: function () {
      if (document.body) translateTree(document.body);
    }
  };

  observe();

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
