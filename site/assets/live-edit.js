/*
 * Geo Media: changes published from the website editor (/editor/).
 *
 * Every element the editor can change carries a data-e="…" id in the HTML (ids starting with "@"
 * are the shared header, footer and menu). Published changes live in Supabase as flat
 * "id.field": value pairs per page, plus "site" (shared parts) and "theme" (fonts and colours).
 * This script lays them over the page:
 *   - from the visitor's last copy, before the page's own scripts start (no flash on repeat visits),
 *   - then from Supabase, at most once a minute, re-applying only what changed.
 * If Supabase can't be reached the page simply shows what is written in the HTML.
 *
 * Loaded without defer in <head> on every page. In the editor's preview (?gm-preview) it also
 * reports the page's editable fields and shows draft changes as they are typed.
 */
(function () {
  "use strict";

  // ── Settings: the Supabase project (the publishable key is safe in public code) ──
  var SB_URL = "https://izpyzbsjcamzoskatgen.supabase.co";
  var SB_KEY = "sb_publishable_ayqnx9zK_eSm-tw8VOnC2w_tVQ4Ws-e";   // publishable key (public by design)

  var MEDIA = SB_URL ? SB_URL + "/storage/v1/object/public/site-media/" : "";
  var CACHE = "gmSiteContent", TTL = 60 * 1000;
  var root = document.documentElement;
  var EDITOR = root.hasAttribute("data-gm-editor");
  var PREVIEW = !EDITOR && /[?&]gm-preview\b/.test(location.search) && window.parent !== window;

  var BRAND = { green: "#16362C", orange: "#EB9922", ink: "#232323", bg: "#F4F4F4" };
  var FONTS = { display: "Readex Pro", text: "Questrial" };
  // Fonts the editor offers. Each is loaded from Google Fonts when chosen.
  var FONT_LIST = ["Readex Pro", "Questrial", "Inter", "Manrope", "DM Sans", "Plus Jakarta Sans", "Outfit", "Sora",
    "Space Grotesk", "Poppins", "Montserrat", "Work Sans", "Urbanist", "Lexend", "Figtree", "Archivo", "Syne",
    "Bricolage Grotesque", "Fraunces", "Playfair Display", "DM Serif Display", "Instrument Serif", "Libre Baskerville", "Lora"];

  // Inline formatting a published piece of text may keep.
  var FORMAT = { EM: 1, STRONG: 1, B: 1, I: 1, BR: 1, SPAN: 1, SMALL: 1, SUP: 1, SUB: 1 };

  window.GMEdit = { url: SB_URL, key: SB_KEY, media: MEDIA, brand: BRAND, fonts: FONTS, fontList: FONT_LIST, page: pageName(), clean: cleanHTML };
  if (EDITOR) return;

  function pageName() {
    var forced = root.getAttribute("data-gm-page");
    if (forced) return forced;
    var seg = location.pathname.replace(/\/+$/, "").split("/").pop() || "index";
    seg = seg.replace(/\.html?$/i, "").toLowerCase();
    return /^[a-z0-9][a-z0-9-]{0,39}$/.test(seg) ? seg : "index";
  }
  var PAGE = window.GMEdit.page;

  // ── Safety: what a published value may contain ──
  function cleanHTML(s) {
    var t = document.createElement("template");
    t.innerHTML = String(s).slice(0, 8000);
    (function walk(n) {
      Array.prototype.slice.call(n.childNodes).forEach(function (c) {
        if (c.nodeType === 3) return;
        if (c.nodeType !== 1 || !FORMAT[c.tagName]) { n.replaceChild(document.createTextNode(c.nodeType === 1 ? c.textContent : ""), c); return; }
        Array.prototype.slice.call(c.attributes).forEach(function (a) {
          if (a.name !== "class" || !/^[A-Za-z0-9 _-]{0,80}$/.test(a.value)) c.removeAttribute(a.name);
        });
        walk(c);
      });
    })(t.content);
    return t.innerHTML;
  }
  function okHref(v) {
    v = String(v || "").trim();
    if (!v || v.length > 2000) return false;
    var m = /^([a-z][a-z0-9+.-]*):/i.exec(v);
    return !m || /^(https?|mailto|tel)$/i.test(m[1]);
  }
  function okMedia(v) {
    v = String(v || "");
    if (MEDIA && v.indexOf(MEDIA) === 0) return /^[A-Za-z0-9/_.-]+$/.test(v.slice(MEDIA.length));
    return /^(\/|\.\/)?[A-Za-z0-9/_. %()-]+\.(webp|jpe?g|png|gif|svg|avif|mp4|webm)$/i.test(v) && v.indexOf("..") < 0;
  }
  function okColor(v) { return /^#[0-9a-f]{6}$/i.test(String(v || "")); }
  function okFont(v) { return FONT_LIST.indexOf(v) > -1; }

  // ── How an element's words are edited ──
  // A link or button with one run of words plus icons: only that run changes. Otherwise the whole content.
  function labelNode(el) {
    if (el.tagName !== "A" && el.tagName !== "BUTTON") return null;
    var run = null, runs = 0;
    for (var c = el.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) { if (/\S/.test(c.nodeValue)) { runs++; run = c; } }
      else if (c.nodeType === 1) { if (!/^(SVG|IMG|I|SPAN)$/i.test(c.tagName) || /\S/.test(c.textContent)) return null; }
    }
    return runs === 1 ? run : null;
  }
  function isTextLeaf(el) {
    if (!/\S/.test(el.textContent)) return false;
    var all = el.getElementsByTagName("*");
    for (var i = 0; i < all.length; i++) {
      if (!FORMAT[all[i].tagName]) return false;
      for (var j = 0; j < all[i].attributes.length; j++) if (all[i].attributes[j].name !== "class") return false;
    }
    return true;
  }
  function kindOf(el) {
    var t = el.tagName;
    if (t === "IMG") return "img";
    if (t === "VIDEO") return "video";
    if (labelNode(el)) return "label";
    if (isTextLeaf(el)) return "text";
    return t === "A" ? "link" : "other";
  }

  // ── Originals, captured once before anything changes ──
  var orig = new Map();
  function capture(el) {
    if (orig.has(el)) return orig.get(el);
    var kind = kindOf(el), o = { kind: kind, style: el.getAttribute("style"), href: el.getAttribute("href") };
    if (kind === "label") o.html = labelNode(el).nodeValue;
    else if (kind === "text") o.html = el.innerHTML;
    if (kind === "img") {
      o.src = el.getAttribute("src"); o.srcset = el.getAttribute("srcset"); o.sizes = el.getAttribute("sizes"); o.alt = el.getAttribute("alt");
      var pic = el.parentNode && el.parentNode.tagName === "PICTURE" ? el.parentNode : null;
      o.sources = pic ? Array.prototype.slice.call(pic.querySelectorAll("source")) : [];
    }
    if (kind === "video") {
      o.src = el.getAttribute("src") || el.getAttribute("data-src"); o.poster = el.getAttribute("poster");
      o.sources = Array.prototype.slice.call(el.querySelectorAll("source"));
      if (!o.src && o.sources[0]) o.src = o.sources[0].getAttribute("src");
    }
    orig.set(el, o);
    return o;
  }
  function setAttr(el, k, v) { if (v === null || v === undefined) el.removeAttribute(k); else el.setAttribute(k, v); }

  // ── Font size relative to the design's own size, kept responsive ──
  var sized = new Set();
  function applySize(el) {
    var k = Number(el.getAttribute("data-gm-size"));
    el.style.removeProperty("font-size");
    if (!k) { sized.delete(el); return; }
    var base = parseFloat(getComputedStyle(el).fontSize) || 16;
    el.style.setProperty("font-size", (base * k).toFixed(2) + "px", "important");
    sized.add(el);
  }
  var rsT;
  window.addEventListener("resize", function () { clearTimeout(rsT); rsT = setTimeout(function () { sized.forEach(applySize); }, 120); });

  // ── One element: put back the original, then lay the fields over it ──
  function applyEl(el, f) {
    var o = capture(el);
    // restore
    if (o.kind === "label") labelNode(el).nodeValue = o.html;
    else if (o.kind === "text" && el.innerHTML !== o.html) el.innerHTML = o.html;
    if (o.href !== null && el.getAttribute("href") !== o.href) el.setAttribute("href", o.href);
    if (o.kind === "img") {
      setAttr(el, "src", o.src); setAttr(el, "srcset", o.srcset); setAttr(el, "sizes", o.sizes); setAttr(el, "alt", o.alt);
      o.sources.forEach(function (s) { if (!s.parentNode) el.parentNode.insertBefore(s, el); });
    }
    if (o.kind === "video") {
      if (el.getAttribute("data-gm-src")) { el.removeAttribute("data-gm-src"); if (o.sources.length) { el.removeAttribute("src"); o.sources.forEach(function (s) { el.appendChild(s); }); } else setAttr(el, "src", o.src); el.load(); }
      setAttr(el, "poster", o.poster);
    }
    setAttr(el, "style", o.style);
    el.removeAttribute("data-gm-size");
    sized.delete(el);
    if (!f) return;

    // apply
    if (typeof f.html === "string") {
      if (o.kind === "label") labelNode(el).nodeValue = f.html.replace(/<[^>]*>/g, "");
      else if (o.kind === "text") el.innerHTML = cleanHTML(f.html);
    }
    if (typeof f.href === "string" && o.href !== null && okHref(f.href)) el.setAttribute("href", f.href.trim());
    if (o.kind === "img") {
      if (typeof f.src === "string" && okMedia(f.src)) {
        o.sources.forEach(function (s) { if (s.parentNode) s.parentNode.removeChild(s); });
        el.setAttribute("src", f.src);
        if (MEDIA && f.src.indexOf(MEDIA) === 0 && /-1600\.(webp|jpg)$/.test(f.src)) {
          el.setAttribute("srcset", f.src.replace(/-1600\.(webp|jpg)$/, "-800.$1") + " 800w, " + f.src + " 1600w");
          if (!o.sizes) el.setAttribute("sizes", "100vw");
        } else el.removeAttribute("srcset");
      }
      if (typeof f.alt === "string") el.setAttribute("alt", f.alt.slice(0, 400));
    }
    if (o.kind === "video") {
      if (typeof f.src === "string" && okMedia(f.src)) {
        o.sources.forEach(function (s) { if (s.parentNode) s.parentNode.removeChild(s); });
        var going = !el.paused;
        el.setAttribute("src", f.src); el.setAttribute("data-gm-src", "1"); el.load();
        if (el.autoplay || going) { var p = el.play(); if (p && p.catch) p.catch(function () {}); }
      }
      if (typeof f.poster === "string" && (f.poster === "" || okMedia(f.poster))) setAttr(el, "poster", f.poster || null);
    }
    var s = f.style;
    if (s && typeof s === "object") {
      if (okColor(s.color)) el.style.setProperty("color", s.color, "important");
      if (s.weight >= 100 && s.weight <= 900) el.style.setProperty("font-weight", String(Math.round(s.weight / 100) * 100), "important");
      if (s.spacing >= -0.1 && s.spacing <= 0.5) el.style.setProperty("letter-spacing", s.spacing + "em", "important");
      if (s.line >= 0.8 && s.line <= 3) el.style.setProperty("line-height", String(s.line), "important");
      if (/^(left|center|right)$/.test(s.align || "")) el.style.setProperty("text-align", s.align, "important");
      if (/^(none|uppercase|lowercase|capitalize)$/.test(s.transform || "")) el.style.setProperty("text-transform", s.transform, "important");
      if (s.size >= 0.4 && s.size <= 3 && s.size !== 1) { el.setAttribute("data-gm-size", String(s.size)); applySize(el); }
    }
    if (f.hide === true) el.style.setProperty("display", "none", "important");
  }

  // "kh.h1.html" -> { "kh.h1": { html: … } }
  function group(data, prefix) {
    var out = {};
    Object.keys(data || {}).forEach(function (k) {
      var i = k.lastIndexOf(".");
      if (i < 1) return;
      var id = prefix + k.slice(0, i);
      (out[id] = out[id] || {})[k.slice(i + 1)] = data[k];
    });
    return out;
  }

  // ── Fonts and colours: rewrite the page's own styles ──
  var declOrig = new WeakMap(), themeKey = "";
  function hexRgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function themeMapper(theme) {
    var cols = [], fonts = [];
    Object.keys(BRAND).forEach(function (k) {
      var v = theme["color." + k];
      if (okColor(v) && v.toLowerCase() !== BRAND[k].toLowerCase()) cols.push({ from: hexRgb(BRAND[k]), hex: BRAND[k].toLowerCase(), to: v });
    });
    Object.keys(FONTS).forEach(function (k) {
      var v = theme["font." + k];
      if (okFont(v) && v !== FONTS[k]) fonts.push({ from: FONTS[k], to: v });
    });
    if (!cols.length && !fonts.length) return null;
    var parts = [];
    cols.forEach(function (c, i) {
      parts.push("(" + c.hex + ")(?![0-9a-f])");
      parts.push("rgba?\\(\\s*" + c.from[0] + ",\\s*" + c.from[1] + ",\\s*" + c.from[2] + "\\s*(,[^)]*)?\\)");
    });
    fonts.forEach(function (f) { parts.push("[\"']?" + f.from.replace(/ /g, "\\s") + "[\"']?"); });
    var re = new RegExp(parts.join("|"), "gi");
    return function (val) {
      if (!val) return val;
      return val.replace(re, function (m) {
        var lm = m.toLowerCase();
        for (var i = 0; i < cols.length; i++) {
          var c = cols[i], rgb = hexRgb(c.to);
          if (lm === c.hex) return c.to;
          if (lm.indexOf("rgb") === 0) {
            var nums = lm.match(/\d+(\.\d+)?/g);
            if (+nums[0] === c.from[0] && +nums[1] === c.from[1] && +nums[2] === c.from[2]) {
              var a = /,([^,)]*)\)$/.exec(m);
              return nums.length > 3 && a ? "rgba(" + rgb.join(", ") + "," + a[1] + ")" : "rgb(" + rgb.join(", ") + ")";
            }
          }
        }
        for (var j = 0; j < fonts.length; j++) if (lm.replace(/["']/g, "") === fonts[j].from.toLowerCase()) return '"' + fonts[j].to + '"';
        return m;
      });
    };
  }
  function eachDecl(fn) {
    function rules(list) {
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        if (r.style) fn(r.style);
        try { if (r.cssRules) rules(r.cssRules); } catch (e) {}
      }
    }
    for (var i = 0; i < document.styleSheets.length; i++) {
      var sh = document.styleSheets[i];
      if (sh.ownerNode && sh.ownerNode.id === "gm-fonts") continue;
      try { rules(sh.cssRules); } catch (e) { /* another site's sheet (Google Fonts): not ours to change */ }
    }
    var styled = document.querySelectorAll("[style]");
    for (var k = 0; k < styled.length; k++) fn(styled[k].style);
  }
  function applyTheme(theme, force) {
    theme = theme || {};
    var key = JSON.stringify(theme);
    if (key === themeKey && !force) return;
    var map = themeMapper(theme);
    if (!map && !themeKey) { themeKey = key; return; }
    themeKey = key;
    // Load the chosen fonts.
    var fams = [];
    Object.keys(FONTS).forEach(function (k) { var v = theme["font." + k]; if (okFont(v) && v !== FONTS[k]) fams.push("family=" + v.replace(/ /g, "+") + ":wght@300;400;500;600;700"); });
    var link = document.getElementById("gm-fonts");
    if (fams.length) {
      var href = "https://fonts.googleapis.com/css2?" + fams.join("&") + "&display=swap";
      if (!link) { link = document.createElement("link"); link.id = "gm-fonts"; link.rel = "stylesheet"; document.head.appendChild(link); }
      if (link.getAttribute("href") !== href) link.setAttribute("href", href);
    } else if (link) link.parentNode.removeChild(link);
    // Rewrite every declaration from its original value.
    eachDecl(function (st) {
      var o = declOrig.get(st);
      if (!o) {
        o = {};
        for (var i = 0; i < st.length; i++) {
          var p = st[i], v = st.getPropertyValue(p);
          if (/#[0-9a-f]{3}|rgb|readex|questrial/i.test(v)) o[p] = [v, st.getPropertyPriority(p)];
        }
        declOrig.set(st, o);
      }
      Object.keys(o).forEach(function (p) {
        var nv = map ? map(o[p][0]) : o[p][0];
        if (st.getPropertyValue(p) !== nv) st.setProperty(p, nv, o[p][1]);
      });
    });
    // Colours written straight into inline SVG.
    if (map) Array.prototype.forEach.call(document.querySelectorAll("[fill],[stroke],[stop-color]"), function (n) {
      ["fill", "stroke", "stop-color"].forEach(function (a) {
        var ok = "data-gm-" + a, v = n.getAttribute(ok) || n.getAttribute(a);
        if (!v) return;
        if (!n.hasAttribute(ok)) n.setAttribute(ok, v);
        n.setAttribute(a, map(v));
      });
    });
  }

  // ── Page title and search description ──
  var metaOrig = null;
  function applyMeta(f) {
    var d = document.querySelector('meta[name="description"]');
    if (!metaOrig) metaOrig = { title: document.title, description: d ? d.getAttribute("content") : "" };
    document.title = f && typeof f.title === "string" && f.title.trim() ? f.title.slice(0, 200) : metaOrig.title;
    if (d) d.setAttribute("content", f && typeof f.description === "string" && f.description.trim() ? f.description.slice(0, 400) : metaOrig.description);
  }

  // ── Lay a full set of pages over this page ──
  var lastFields = {}, ready = false;
  function applyAll(pages) {
    pages = pages || {};
    var fields = group(pages.site, "@"), own = group(pages[PAGE], "");
    Object.keys(own).forEach(function (k) { fields[k] = own[k]; });
    var meta = fields.meta; delete fields.meta;
    applyMeta(meta);
    var seen = {}, changed = false;
    Array.prototype.forEach.call(document.querySelectorAll("[data-e]"), function (el) {
      var id = el.getAttribute("data-e"), f = fields[id], key = f ? JSON.stringify(f) : "";
      seen[id] = 1;
      // Only touch elements whose fields changed since the last pass (or that were changed before).
      if ((lastFields[id] || "") === key && orig.has(el)) return;
      if (!f && !orig.has(el)) { lastFields[id] = ""; return; }
      try { applyEl(el, f); } catch (e) {}
      if ((lastFields[id] || "") !== key) changed = true;
      lastFields[id] = key;
    });
    try { applyTheme(pages.theme); } catch (e) {}
    // Tell scripts that measure the page (the home page headline, the timeline) that words or pictures changed.
    if (changed) document.dispatchEvent(new Event("gm:applied"));
  }

  function readCache() { try { return JSON.parse(localStorage.getItem(CACHE) || "null"); } catch (e) { return null; } }
  function writeCache(c) { try { localStorage.setItem(CACHE, JSON.stringify(c)); } catch (e) {} }

  function fetchLive() {
    if (!SB_URL || !SB_KEY || !window.fetch) return Promise.resolve(null);
    var h = { apikey: SB_KEY, "Content-Type": "application/json", Accept: "application/json" };
    if (SB_KEY.indexOf("eyJ") === 0) h.Authorization = "Bearer " + SB_KEY;
    return fetch(SB_URL + "/rest/v1/rpc/get_site_content", { method: "POST", headers: h, body: "{}", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return j && j.success && j.pages && typeof j.pages === "object" ? j.pages : null; })
      .catch(function () { return null; });
  }

  // ── Preview inside the editor ──
  var draft = null;
  function previewSetup() {
    try { draft = JSON.parse(sessionStorage.getItem("gmDraft") || "null"); } catch (e) { draft = null; }
    var css = document.createElement("style");
    css.textContent = "html.gm-pick [data-e]{cursor:pointer}html.gm-pick [data-e]:hover{outline:2px dashed #EB9922!important;outline-offset:2px}" +
      "[data-e].gm-flash{outline:3px solid #EB9922!important;outline-offset:3px;transition:outline-color .6s}";
    document.head.appendChild(css);
    root.classList.add("gm-pick");
    document.addEventListener("click", function (e) {
      if (!root.classList.contains("gm-pick")) return;
      var el = e.target.closest && e.target.closest("[data-e]");
      e.preventDefault(); e.stopPropagation();
      if (el) parent.postMessage({ gm: "pick", id: el.getAttribute("data-e") }, location.origin);
    }, true);
    window.addEventListener("message", function (e) {
      if (e.origin !== location.origin || !e.data || !e.data.gm) return;
      var m = e.data;
      if (m.gm === "draft") { draft = m.pages; applyAll(draft); }
      if (m.gm === "mode") root.classList.toggle("gm-pick", !!m.pick);
      if (m.gm === "focus") {
        var el = document.querySelector('[data-e="' + String(m.id).replace(/"/g, "") + '"]');
        if (el) {
          el.scrollIntoView({ block: "center", behavior: "smooth" });
          el.classList.add("gm-flash"); setTimeout(function () { el.classList.remove("gm-flash"); }, 1400);
        }
      }
    });
  }
  function describe() {
    var d = document.querySelector('meta[name="description"]');
    var list = Array.prototype.map.call(document.querySelectorAll("[data-e]"), function (el) {
      var o = capture(el);
      var sec = el.closest("section,header,footer,article,aside,main,nav");
      var h = sec && sec.querySelector("h1,h2,h3");
      return {
        id: el.getAttribute("data-e"), tag: el.tagName.toLowerCase(), kind: o.kind,
        cls: (el.getAttribute("class") || "").slice(0, 60),
        html: o.html === undefined ? null : o.html, href: o.href, src: o.src || null, alt: o.alt === undefined ? null : o.alt,
        poster: o.poster === undefined ? null : o.poster,
        section: ((sec && (sec.getAttribute("aria-label") || (h && (h.innerText || h.textContent)))) || "").replace(/\s+/g, " ").trim(),
        text: (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80)
      };
    });
    return { page: PAGE, title: metaOrig ? metaOrig.title : document.title, description: metaOrig ? metaOrig.description : (d ? d.getAttribute("content") : ""), fields: list };
  }

  // ── Start ──
  var cached = readCache();
  if (PREVIEW) previewSetup();
  function onInteractive() {
    if (ready) return;
    ready = true;
    // Capture every original first (the preview reports them as the page's defaults).
    if (PREVIEW) Array.prototype.forEach.call(document.querySelectorAll("[data-e]"), capture);
    applyMeta(null);
    applyAll(PREVIEW ? draft : cached && cached.pages);
    if (PREVIEW) { parent.postMessage({ gm: "ready", info: describe() }, location.origin); return; }
    if (!cached || Date.now() - (cached.t || 0) > TTL) fetchLive().then(function (pages) {
      if (!pages) return;
      writeCache({ t: Date.now(), pages: pages });
      applyAll(pages);
    });
  }
  if (document.readyState === "loading") document.addEventListener("readystatechange", function () { if (document.readyState !== "loading") onInteractive(); });
  else onInteractive();
  // Stylesheets that arrive late (or load after this ran) get the fonts and colours too.
  window.addEventListener("load", function () {
    var pages = PREVIEW ? draft : (readCache() || {}).pages;
    if (pages && pages.theme) try { applyTheme(pages.theme, true); } catch (e) {}
  });
})();
