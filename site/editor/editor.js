/*
 * Geo Media website editor.
 *
 * Signs in with Supabase Auth and talks to the site-content functions and the site-media bucket
 * (see supabase/01_website_editor.sql). Supabase checks the account on every publish and upload,
 * so this page holds no special powers of its own.
 *
 * The page being edited runs in the preview frame with ?gm-preview: it reports its editable
 * fields (and their original values) and shows the draft as it is typed. Clicking something in the
 * preview opens its field here.
 */
(function () {
  "use strict";

  var G = window.GMEdit || {};
  var SB = G.url, KEY = G.key, MEDIA = G.media;
  var clean = G.clean || function (s) { return s; };
  var $ = function (id) { return document.getElementById(id); };

  var PAGES = [
    { group: "Whole site" },
    { id: "theme", label: "Fonts & colours", kind: "Whole site" },
    { id: "site", label: "Header, menu & footer", kind: "On every page" },
    { group: "Pages" },
    { id: "index", label: "Home" },
    { id: "about", label: "About" },
    { id: "work", label: "Work" },
    { id: "work-photography", label: "Work · Photography" },
    { id: "work-video", label: "Work · Video" },
    { id: "work-weddings", label: "Work · Weddings" },
    { id: "work-livestream", label: "Work · Livestream" },
    { id: "work-content", label: "Work · Content" },
    { id: "work-brand", label: "Work · Brand" },
    { id: "services", label: "Services" },
    { id: "contact", label: "Contact" },
    { id: "privacy", label: "Privacy" },
    { id: "terms", label: "Terms" },
    { id: "credits", label: "Photo credits" },
    { id: "404", label: "Page not found" }
  ];
  var PAGE_BY_ID = {};
  PAGES.forEach(function (p) { if (p.id) PAGE_BY_ID[p.id] = p; });
  var COLOR_NAMES = { green: "Brand green", orange: "Brand orange", ink: "Charcoal (text)", bg: "Light grey (background)" };
  var FONT_NAMES = { display: "Headings font", text: "Body text font" };

  var session = null, me = null, offline = false;
  var pub = {};        // published: page -> { key: value }
  var work = {};       // being edited: page -> { key: value }
  var info = {};       // page -> what the preview reported (fields and their originals)
  var cur = null;      // page open in the panel
  var shown = null;    // page shown in the preview
  var cards = {};      // field id -> refresh()

  // ---------- helpers ----------
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "text") n.textContent = v;
      else if (k === "html") n.innerHTML = v;
      else if (k === "on") Object.keys(v).forEach(function (ev) { n.addEventListener(ev, v[ev]); });
      else if (k === "class") n.className = v;
      else n.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o || {})); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function store(k, v) { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function load(k) { try { return JSON.parse(sessionStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function fileOf(page) { return "../" + page + ".html"; }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  var toastT;
  function toast(msg, bad) {
    var t = $("toast");
    t.textContent = msg; t.hidden = false; t.classList.toggle("is-bad", !!bad);
    clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, bad ? 7000 : 3500);
  }
  function notice(html) { var n = $("notice"); if (!html) { n.hidden = true; return; } n.innerHTML = html; n.hidden = false; }

  // ---------- Supabase ----------
  function setSession(j) {
    session = { access: j.access_token, refresh: j.refresh_token, exp: Date.now() / 1000 + (j.expires_in || 3600), email: (j.user && j.user.email) || (session && session.email) || "" };
    store("gmEditorSession", session);
  }
  async function authCall(grant, body) {
    var r = await fetch(SB + "/auth/v1/token?grant_type=" + grant, {
      method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify(body)
    });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) {
      var m = j.error_description || j.msg || j.message || "Sign-in failed";
      if (/invalid login/i.test(m)) m = "That email and password don't match an editor account.";
      if (/not confirmed/i.test(m)) m = "This account hasn't been confirmed yet.";
      throw new Error(m);
    }
    setSession(j);
  }
  async function token() {
    if (!session) throw new Error("Signed out");
    if (session.exp - 60 < Date.now() / 1000) {
      try { await authCall("refresh_token", { refresh_token: session.refresh }); }
      catch (e) { signOut(true); throw new Error("Your session ended. Please sign in again."); }
    }
    return session.access;
  }
  async function rpc(fn, args) {
    var r = await fetch(SB + "/rest/v1/rpc/" + fn, {
      method: "POST",
      headers: { apikey: KEY, Authorization: "Bearer " + (await token()), "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(args || {})
    });
    var txt = await r.text(), j = null;
    try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = null; }
    if (!r.ok) {
      var err = new Error((j && (j.message || j.hint)) || ("Supabase answered " + r.status));
      err.code = j && j.code; err.status = r.status;
      if (err.code === "PGRST202" || err.code === "42883") err.missing = true;
      throw err;
    }
    return j;
  }
  async function putFile(path, blob, onProgress) {
    var tok = await token();
    return new Promise(function (res, rej) {
      var x = new XMLHttpRequest();
      x.open("POST", SB + "/storage/v1/object/site-media/" + path);
      x.setRequestHeader("apikey", KEY);
      x.setRequestHeader("Authorization", "Bearer " + tok);
      x.setRequestHeader("Content-Type", blob.type);
      x.setRequestHeader("cache-control", "31536000");
      x.setRequestHeader("x-upsert", "false");
      if (onProgress) x.upload.onprogress = function (e) { if (e.lengthComputable) onProgress(e.loaded / e.total); };
      x.onload = function () {
        if (x.status >= 200 && x.status < 300) return res();
        var j = {}; try { j = JSON.parse(x.responseText); } catch (e) {}
        var m = j.message || j.error || ("Upload failed (" + x.status + ")");
        if (/bucket not found/i.test(m)) m = "The photo store isn't set up yet (site-media bucket). Run supabase/01_website_editor.sql.";
        if (/row-level security|unauthorized|403/i.test(m)) m = "Supabase didn't allow this upload. Only editor accounts can add files.";
        if (/exceeded|too large|413/i.test(m) || x.status === 413) m = "That file is too big for the store (50 MB at most).";
        rej(new Error(m));
      };
      x.onerror = function () { rej(new Error("The upload didn't get through. Check the connection and try again.")); };
      x.send(blob);
    });
  }

  // ---------- uploads ----------
  function canvasBlob(c, type, q) { return new Promise(function (res) { c.toBlob(res, type, q); }); }
  async function encode(src, w, h) {
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    var x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, w, h);
    var b = await canvasBlob(c, "image/webp", 0.82);
    if (!b || b.type !== "image/webp") b = await canvasBlob(c, "image/jpeg", 0.85); // Safari can't make WebP
    return b;
  }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  async function uploadPhoto(file, page) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error(file.name + ": use a JPG, PNG or WebP photo. (iPhone HEIC photos: export them as JPG first.)");
    if (file.size > 40 * 1024 * 1024) throw new Error(file.name + " is over 40 MB. Export a smaller copy first.");
    var bmp = await createImageBitmap(file);
    var w0 = bmp.width, h0 = bmp.height;
    var w = Math.round(Math.min(1600, w0, 2200 * w0 / h0)), h = Math.round(w * h0 / w0);
    var sw = Math.min(800, w), sh = Math.round(sw * h0 / w0);
    var large = await encode(bmp, w, h), small = await encode(bmp, sw, sh);
    if (bmp.close) bmp.close();
    var ext = large.type === "image/webp" ? "webp" : "jpg";
    var base = page + "/" + newId() + "_" + w + "x" + h;
    await putFile(base + "-1600." + ext, large);
    await putFile(base + "-800." + ext, small);
    return MEDIA + base + "-1600." + ext;
  }
  async function uploadVideo(file, page, onProgress) {
    if (!/^video\/(mp4|webm)$/.test(file.type)) throw new Error(file.name + ": use an MP4 or WebM video.");
    if (file.size > 50 * 1024 * 1024) throw new Error(file.name + " is over 50 MB. Export a shorter or smaller copy (1080p, about 8 Mbps, works well).");
    var path = page + "/" + newId() + "." + (file.type === "video/webm" ? "webm" : "mp4");
    await putFile(path, file, onProgress);
    return MEDIA + path;
  }
  function pick(kind) {
    return new Promise(function (res) {
      var inp = $(kind === "video" ? "file-video" : "file-photo");
      inp.value = "";
      inp.onchange = function () { res(inp.files && inp.files[0] ? inp.files[0] : null); };
      inp.click();
    });
  }
  function canUpload() {
    if (offline || !(me && me.can_edit)) { toast("Sign in with an editor account to upload files.", true); return false; }
    return true;
  }

  // ---------- values ----------
  function storePage(id) { return id.charAt(0) === "@" ? "site" : shownOr(cur); }
  function shownOr(p) { return p === "site" || p === "theme" ? shown : p; }
  function keyBase(id) { return id.replace(/^@/, ""); }
  function W(page) { return (work[page] = work[page] || {}); }
  function get(page, key, def) { var w = W(page); return has(w, key) ? w[key] : def; }
  function set(page, key, v, def) {
    var w = W(page);
    var empty = v === null || v === undefined || (typeof v === "object" && !Object.keys(v).length);
    if (empty || same(v, def)) delete w[key]; else w[key] = v;
    afterChange();
  }
  function dirtyPages() {
    var all = {};
    Object.keys(work).concat(Object.keys(pub)).forEach(function (p) { all[p] = 1; });
    return Object.keys(all).filter(function (p) { return !same(work[p] || {}, pub[p] || {}); });
  }
  function changedCount() {
    var n = 0;
    dirtyPages().forEach(function (p) {
      var a = work[p] || {}, b = pub[p] || {};
      Object.keys(a).forEach(function (k) { if (!same(a[k], b[k])) n++; });
      Object.keys(b).forEach(function (k) { if (!has(a, k)) n++; });
    });
    return n;
  }
  var draftT;
  function afterChange() {
    var n = changedCount();
    var btn = $("publish-btn");
    btn.disabled = !n || offline || !(me && me.can_edit);
    btn.textContent = n ? "Publish " + n + " change" + (n === 1 ? "" : "s") : "Published";
    $("discard-btn").disabled = !n;
    var dirty = dirtyPages();
    document.querySelectorAll("#pages button").forEach(function (b) {
      var d = b.querySelector(".dot");
      d.hidden = dirty.indexOf(b.getAttribute("data-page")) < 0;
    });
    clearTimeout(draftT); draftT = setTimeout(sendDraft, 40);
  }
  function draftPages() {
    var all = clone(pub);
    Object.keys(work).forEach(function (p) { all[p] = clone(work[p]); });
    return all;
  }
  function sendDraft() {
    var d = draftPages();
    store("gmDraft", d);
    var f = $("preview");
    if (f.contentWindow) f.contentWindow.postMessage({ gm: "draft", pages: d }, location.origin);
  }

  // ---------- preview ----------
  var pickMode = true;
  function loadPreview(page) {
    store("gmDraft", draftPages());
    shown = page;
    $("preview").src = fileOf(page) + "?gm-preview=1";
    $("stage-page").textContent = (PAGE_BY_ID[page] ? PAGE_BY_ID[page].label : page) + " · loading…";
    $("open-live").href = fileOf(page);
  }
  function focusOnPage(id) {
    var f = $("preview");
    if (f.contentWindow) f.contentWindow.postMessage({ gm: "focus", id: id }, location.origin);
  }
  window.addEventListener("message", function (e) {
    if (e.origin !== location.origin || !e.data || !e.data.gm || e.source !== $("preview").contentWindow) return;
    var m = e.data;
    if (m.gm === "ready") {
      var p = m.info.page;
      info[p] = m.info;
      shown = p;
      $("stage-page").textContent = PAGE_BY_ID[p] ? PAGE_BY_ID[p].label : p;
      $("open-live").href = fileOf(p);
      e.source.postMessage({ gm: "mode", pick: pickMode }, location.origin);
      sendDraft();
      // Browsing to another page in the preview opens it here too.
      if (cur !== "site" && cur !== "theme" && cur !== p && PAGE_BY_ID[p]) { setPage(p, true); return; }
      if (cur !== "theme") render();
    }
    if (m.gm === "pick") openField(m.id);
  });
  function openField(id) {
    if (id.charAt(0) === "@" && cur !== "site") setPage("site", true);
    else if (id.charAt(0) !== "@" && (cur === "site" || cur === "theme" || cur !== shown)) setPage(shown, true);
    var card = document.querySelector('.field[data-id="' + id.replace(/"/g, "") + '"]');
    if (!card) return;
    $("filter").value = ""; applyFilter();
    var sec = card.closest("details"); if (sec) sec.open = true;
    card.scrollIntoView({ block: "center", behavior: "smooth" });
    document.querySelectorAll(".field.is-target").forEach(function (n) { n.classList.remove("is-target"); });
    card.classList.add("is-target");
    setTimeout(function () { card.classList.remove("is-target"); }, 2200);
    var input = card.querySelector(".rich, input[type=text], textarea");
    if (input) setTimeout(function () { input.focus({ preventScroll: true }); }, 350);
  }

  // ---------- fields ----------
  function kindName(f) {
    var t = f.tag;
    if (/^h[1-6]$/.test(t)) return "Heading";
    if (t === "p") return "Paragraph";
    if (t === "li") return "List item";
    if (t === "img") return "Photo";
    if (t === "video") return "Video";
    if (t === "button") return "Button";
    if (t === "a") return f.kind === "link" ? "Link" : (/btn|pill|b5|cta|button/i.test(f.cls) ? "Button" : "Link text");
    if (t === "blockquote") return "Quote";
    if (t === "figcaption") return "Caption";
    return "Text";
  }

  function head(f, card, opts) {
    var styleBtn = opts.style ? el("button", { class: "iconbtn", type: "button", "aria-pressed": "false", title: "Size, weight, colour and more", text: "Style" }) : null;
    var row = el("div", { class: "field__head" }, [
      el("span", { class: "field__kind", text: kindName(f) }),
      el("span", { class: "field__id", text: f.text && f.kind !== "text" && f.kind !== "label" ? f.text.slice(0, 40) : "" }),
      el("span", { class: "grow" }),
      el("span", { class: "badge", text: "Changed" }),
      el("button", { class: "iconbtn", type: "button", title: "Show it on the page", text: "Show", on: { click: function () { focusOnPage(f.id); } } }),
      styleBtn,
      el("button", { class: "iconbtn", type: "button", title: "Put back what came with the website", text: "Reset", on: { click: function () { resetField(f); } } })
    ]);
    return { row: row, styleBtn: styleBtn };
  }
  function resetField(f) {
    var page = storePage(f.id), base = keyBase(f.id) + ".";
    var w = W(page);
    Object.keys(w).forEach(function (k) { if (k.indexOf(base) === 0) delete w[k]; });
    afterChange();
    if (cards[f.id]) cards[f.id]();
  }
  function isChanged(f) {
    var w = W(storePage(f.id)), base = keyBase(f.id) + ".";
    return Object.keys(w).some(function (k) { return k.indexOf(base) === 0; });
  }

  function richBox(f, page, key, def) {
    var heading = /^h[1-6]$/.test(f.tag);
    var box = el("div", { class: "rich" + (heading ? " rich--h" : ""), contenteditable: "true", role: "textbox", "aria-multiline": "true", "aria-label": kindName(f) });
    var emBtn = el("button", { class: "iconbtn", type: "button", title: "Highlight the selected words (the site's accent style)", html: "<em>Highlight</em>" });
    var bar = el("div", { class: "richbar" }, [emBtn, el("span", { class: "hint", text: "Enter = new line" })]);
    var defClean = clean(def || "");
    box.addEventListener("input", function () {
      var v = clean(box.innerHTML).replace(/(<br>)+$/, "");
      set(page, key, v === defClean ? undefined : v, undefined);
      refreshChanged();
    });
    box.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); document.execCommand("insertLineBreak"); }
    });
    box.addEventListener("paste", function (e) {
      e.preventDefault();
      document.execCommand("insertText", false, (e.clipboardData || window.clipboardData).getData("text/plain"));
    });
    emBtn.addEventListener("mousedown", function (e) { e.preventDefault(); });
    emBtn.addEventListener("click", function () {
      var sel = window.getSelection();
      if (!sel.rangeCount || !box.contains(sel.anchorNode)) return;
      var r = sel.getRangeAt(0), n = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentNode;
      var em = n.closest && n.closest("em");
      if (em && box.contains(em)) { while (em.firstChild) em.parentNode.insertBefore(em.firstChild, em); em.parentNode.removeChild(em); }
      else if (!r.collapsed) { var w = document.createElement("em"); w.appendChild(r.extractContents()); r.insertNode(w); }
      box.dispatchEvent(new Event("input"));
    });
    var refreshChanged = function () {};
    return {
      nodes: [box, bar],
      refresh: function () { var v = get(page, key, def || ""); if (document.activeElement !== box) box.innerHTML = clean(v); },
      onChanged: function (fn) { refreshChanged = fn; }
    };
  }

  function textInput(page, key, def, label, opts) {
    opts = opts || {};
    var inp = el(opts.long ? "textarea" : "input", opts.long ? { rows: "3" } : { type: "text" });
    if (opts.placeholder) inp.setAttribute("placeholder", opts.placeholder);
    var wrap = el("label", { class: "sub" }, [label, inp]);
    inp.addEventListener("input", function () {
      var v = inp.value;
      if (opts.check && v && !opts.check(v)) { inp.setCustomValidity("Not allowed"); inp.reportValidity(); return; }
      inp.setCustomValidity("");
      set(page, key, v, def || "");
      if (opts.after) opts.after();
    });
    return { node: wrap, refresh: function () { var v = get(page, key, def || ""); if (inp.value !== v) inp.value = v || ""; } };
  }
  function okHref(v) { var m = /^([a-z][a-z0-9+.-]*):/i.exec(v.trim()); return !m || /^(https?|mailto|tel)$/i.test(m[1]); }

  function styleBox(f, page, key, after) {
    var box = el("div", { class: "style", hidden: true });
    function S() { return clone(get(page, key, {})); }
    function put(prop, v) { var s = S(); if (v === null || v === "" || v === undefined) delete s[prop]; else s[prop] = v; set(page, key, s, {}); after(); refresh(); }
    var sizeOut = el("span", { text: "100%" });
    var size = el("input", { type: "range", min: "40", max: "250", step: "5", value: "100" });
    size.addEventListener("input", function () { var k = Number(size.value) / 100; sizeOut.textContent = size.value + "%"; put("size", k === 1 ? null : k); });
    function sel(opts, prop, num) {
      var s = el("select", {}, opts.map(function (o) { return el("option", { value: o[0], text: o[1] }); }));
      s.addEventListener("change", function () { put(prop, s.value === "" ? null : (num ? Number(s.value) : s.value)); });
      return s;
    }
    var weight = sel([["", "Default"], ["300", "Light"], ["400", "Regular"], ["500", "Medium"], ["600", "Semibold"], ["700", "Bold"], ["800", "Extra bold"]], "weight", true);
    var spacing = sel([["", "Default"], ["-0.03", "Tighter"], ["-0.015", "Tight"], ["0", "Normal"], ["0.04", "Wide"], ["0.08", "Wider"], ["0.15", "Widest"]], "spacing", true);
    var line = sel([["", "Default"], ["1", "1.0"], ["1.1", "1.1"], ["1.2", "1.2"], ["1.35", "1.35"], ["1.5", "1.5"], ["1.7", "1.7"], ["2", "2.0"]], "line", true);
    var align = sel([["", "Default"], ["left", "Left"], ["center", "Centre"], ["right", "Right"]], "align");
    var tcase = sel([["", "Default"], ["none", "As typed"], ["uppercase", "UPPERCASE"], ["lowercase", "lowercase"], ["capitalize", "Capitalised"]], "transform");
    var swatches = el("div", { class: "swatches" });
    var colorBtns = [];
    [["", "Default"], [G.brand.green, "Green"], [G.brand.orange, "Orange"], [G.brand.ink, "Charcoal"], [G.brand.bg, "Light grey"], ["#FFFFFF", "White"], ["#000000", "Black"]].forEach(function (c) {
      var b = el("button", { type: "button", class: "swatch" + (c[0] ? "" : " swatch--none"), title: c[1], "aria-label": "Colour: " + c[1], "data-c": c[0] });
      if (c[0]) b.style.background = c[0];
      b.addEventListener("click", function () { put("color", c[0] || null); });
      colorBtns.push(b); swatches.appendChild(b);
    });
    var custom = el("input", { type: "color", title: "Any colour", "aria-label": "Pick any colour" });
    custom.addEventListener("input", function () { put("color", custom.value.toUpperCase()); });
    swatches.appendChild(custom);
    var hide = el("input", { type: "checkbox" });
    hide.addEventListener("change", function () { set(page, keyBase(f.id) + ".hide", hide.checked ? true : undefined, undefined); after(); });

    var isText = f.kind === "text" || f.kind === "label" || f.kind === "other";
    if (isText) {
      box.appendChild(el("label", { class: "full" }, [el("span", {}, ["Size ", sizeOut]), size]));
      box.appendChild(el("label", { class: "full" }, ["Colour", swatches]));
      box.appendChild(el("label", {}, ["Weight", weight]));
      box.appendChild(el("label", {}, ["Letter spacing", spacing]));
      box.appendChild(el("label", {}, ["Line height", line]));
      box.appendChild(el("label", {}, ["Align", align]));
      box.appendChild(el("label", {}, ["Capitals", tcase]));
    }
    box.appendChild(el("label", { class: "check full" }, [hide, "Hide this on the website"]));

    function refresh() {
      var s = get(page, key, {});
      var k = s.size || 1; size.value = String(Math.round(k * 100)); sizeOut.textContent = Math.round(k * 100) + "%";
      weight.value = s.weight ? String(s.weight) : ""; spacing.value = s.spacing !== undefined ? String(s.spacing) : "";
      line.value = s.line ? String(s.line) : ""; align.value = s.align || ""; tcase.value = s.transform || "";
      colorBtns.forEach(function (b) { b.setAttribute("aria-pressed", String((b.getAttribute("data-c") || "") === (s.color || ""))); });
      if (s.color) custom.value = s.color.toLowerCase();
      hide.checked = get(page, keyBase(f.id) + ".hide", false) === true;
    }
    return { node: box, refresh: refresh };
  }

  function mediaBox(f, page, isVideo, after) {
    var base = keyBase(f.id);
    var thumb = el("div", { class: "media__thumb" });
    var status = el("span", { class: "media__status", "aria-live": "polite" });
    var up = el("button", { class: "btn btn--tiny", type: "button", text: isVideo ? "Upload video" : "Upload photo" });
    var side = el("div", { class: "media__side" }, [el("div", { class: "media__actions" }, [up, status])]);
    var alt = null, poster = null;
    if (!isVideo) {
      alt = textInput(page, base + ".alt", f.alt || "", "Description (read aloud to blind visitors)", { after: after });
      side.appendChild(alt.node);
    } else {
      var pbtn = el("button", { class: "btn btn--tiny btn--ghost", type: "button", text: "Upload cover image" });
      side.querySelector(".media__actions").insertBefore(pbtn, status);
      pbtn.addEventListener("click", async function () {
        if (!canUpload()) return;
        var file = await pick("photo"); if (!file) return;
        status.textContent = "Uploading cover…";
        try { set(page, base + ".poster", await uploadPhoto(file, page), f.poster || ""); status.textContent = "Uploaded."; after(); refresh(); }
        catch (e) { status.textContent = ""; toast(e.message, true); }
      });
    }
    up.addEventListener("click", async function () {
      if (!canUpload()) return;
      var file = await pick(isVideo ? "video" : "photo"); if (!file) return;
      up.disabled = true; status.textContent = "Uploading…";
      try {
        var url = isVideo ? await uploadVideo(file, page, function (p) { status.textContent = "Uploading " + Math.round(p * 100) + "%"; }) : await uploadPhoto(file, page);
        set(page, base + ".src", url, f.src || "");
        status.textContent = "Uploaded. Publish to put it live.";
        after(); refresh();
      } catch (e) { status.textContent = ""; toast(e.message, true); }
      up.disabled = false;
    });
    function resolve(src) { if (!src) return ""; if (/^(https?:)?\/\//.test(src) || src.charAt(0) === "/") return src; return "../" + src.replace(/^\.\//, ""); }
    function refresh() {
      var src = get(page, base + ".src", f.src || "");
      thumb.innerHTML = "";
      if (isVideo) {
        var pv = get(page, base + ".poster", f.poster || "");
        if (src) thumb.appendChild(el("video", { src: resolve(src), poster: pv ? resolve(pv) : null, muted: true, preload: "metadata", playsinline: true }));
        else thumb.textContent = "No video";
      } else if (src) thumb.appendChild(el("img", { src: resolve(src), alt: "", loading: "lazy" }));
      else thumb.textContent = "No photo";
      if (alt) alt.refresh();
    }
    return { node: el("div", { class: "media" }, [thumb, side]), refresh: refresh };
  }

  function fieldCard(f) {
    var page = storePage(f.id), base = keyBase(f.id);
    var card = el("div", { class: "field", "data-id": f.id });
    var hasStyle = f.kind !== "img" && f.kind !== "video" && f.kind !== "link";
    var h = head(f, card, { style: true });
    card.appendChild(h.row);
    var parts = [];
    var mark = function () { card.classList.toggle("is-changed", isChanged(f)); };
    var search = [kindName(f), f.text, f.alt, f.src, f.href, f.section].join(" ").toLowerCase();

    if (f.kind === "text") {
      var r = richBox(f, page, base + ".html", f.html);
      r.nodes.forEach(function (n) { card.appendChild(n); });
      r.onChanged(mark);
      parts.push(r);
    } else if (f.kind === "label") {
      var t = textInput(page, base + ".html", f.html || "", "Words", { after: mark });
      card.appendChild(t.node); parts.push(t);
    } else if (f.kind === "img" || f.kind === "video") {
      var m = mediaBox(f, page, f.kind === "video", mark);
      card.appendChild(m.node); parts.push(m);
    }
    if (f.href !== null && f.href !== undefined) {
      var l = textInput(page, base + ".href", f.href, "Goes to", { check: okHref, after: mark, placeholder: "contact.html, https://…, mailto:…, tel:…" });
      card.appendChild(l.node); parts.push(l);
    }
    var st = styleBox(f, page, base + ".style", mark);
    card.appendChild(st.node); parts.push(st);
    h.styleBtn.addEventListener("click", function () {
      st.node.hidden = !st.node.hidden;
      h.styleBtn.setAttribute("aria-pressed", String(!st.node.hidden));
    });
    if (!hasStyle) h.styleBtn.textContent = "More";
    card.setAttribute("data-search", search);
    cards[f.id] = function () { parts.forEach(function (p) { p.refresh(); }); mark(); };
    cards[f.id]();
    return card;
  }

  // ---------- panels ----------
  function section(title, open, kids, count) {
    var d = el("details", { class: "sec", open: open || null }, [
      el("summary", {}, [el("span", { text: title }), el("small", { text: count ? count + " item" + (count === 1 ? "" : "s") : "" })])
    ]);
    d.appendChild(el("div", { class: "sec__body" }, kids));
    return d;
  }
  function prettySection(prefix, label) {
    var names = { nav: "Top bar", menu: "Phone menu", footer: "Footer" };
    if (names[prefix]) return names[prefix];
    label = (label || "").replace(/\s+/g, " ").trim();
    if (label) return label.length > 46 ? label.slice(0, 44) + "…" : label;
    return prefix.charAt(0).toUpperCase() + prefix.slice(1).replace(/-/g, " ");
  }

  function render() {
    cards = {};
    var form = $("form");
    form.innerHTML = "";
    if (cur === "theme") { renderTheme(form); applyFilter(); afterChange(); return; }
    var pageInfo = info[shown];
    if (!pageInfo || (cur !== "site" && shown !== cur)) { form.appendChild(el("p", { class: "muted", text: "Loading the page…" })); return; }
    var siteWide = cur === "site";
    var list = pageInfo.fields.filter(function (f) { return (f.id.charAt(0) === "@") === siteWide; });
    var groups = [], byKey = {};
    list.forEach(function (f) {
      var prefix = f.id.replace(/^@/, "").split(".")[0];
      if (!byKey[prefix]) { byKey[prefix] = { prefix: prefix, label: f.section, items: [] }; groups.push(byKey[prefix]); }
      byKey[prefix].items.push(f);
    });
    if (!siteWide) form.appendChild(metaPanel(pageInfo));
    groups.forEach(function (g, i) {
      form.appendChild(section(prettySection(g.prefix, siteWide ? "" : g.label), i === 0, g.items.map(fieldCard), g.items.length));
    });
    if (!groups.length) form.appendChild(el("p", { class: "muted", text: siteWide ? "This page doesn't use the shared header and footer. Open another page in the preview." : "Nothing on this page can be edited yet." }));
    applyFilter();
    afterChange();
  }

  function metaPanel(pi) {
    var page = cur;
    var t = textInput(page, "meta.title", pi.title, "Title (browser tab and Google)", {});
    var d = textInput(page, "meta.description", pi.description, "Description (under the title in Google)", { long: true });
    t.refresh(); d.refresh();
    var card = el("div", { class: "field", "data-search": "title description google search seo" }, [t.node, d.node]);
    return section("Search listing", false, [card]);
  }

  function loadFontCss(name) {
    var id = "gf-" + name.replace(/\W/g, "");
    if (document.getElementById(id)) return;
    document.head.appendChild(el("link", { id: id, rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=" + name.replace(/ /g, "+") + ":wght@400;500&display=swap" }));
  }
  function renderTheme(form) {
    var page = "theme";
    var fontCards = Object.keys(G.fonts).map(function (k) {
      var key = "font." + k, def = G.fonts[k];
      var s = el("select", {}, G.fontList.map(function (n) { return el("option", { value: n, text: n + (n === def ? " (original)" : "") }); }));
      var prev = el("div", { class: "fontprev", text: k === "display" ? "Seen is believed." : "Photography, film and livestreams from Kampala." });
      var card = el("div", { class: "field", "data-search": "font typography " + k }, [
        el("div", { class: "field__head" }, [el("span", { class: "field__kind", text: FONT_NAMES[k] }), el("span", { class: "grow" }), el("span", { class: "badge", text: "Changed" }),
          el("button", { class: "iconbtn", type: "button", text: "Reset", on: { click: function () { set(page, key, undefined, def); refresh(); } } })]),
        s, prev
      ]);
      function refresh() { var v = get(page, key, def); s.value = v; loadFontCss(v); prev.style.fontFamily = '"' + v + '", system-ui'; card.classList.toggle("is-changed", v !== def); }
      s.addEventListener("change", function () { set(page, key, s.value, def); refresh(); });
      refresh();
      return card;
    });
    var colorCards = Object.keys(G.brand).map(function (k) {
      var key = "color." + k, def = G.brand[k];
      var pickr = el("input", { type: "color" }), hex = el("input", { type: "text", maxlength: "7", spellcheck: "false" });
      var card = el("div", { class: "field", "data-search": "colour color " + COLOR_NAMES[k] }, [
        el("div", { class: "field__head" }, [el("span", { class: "field__kind", text: COLOR_NAMES[k] }), el("span", { class: "field__id", text: "was " + def }), el("span", { class: "grow" }), el("span", { class: "badge", text: "Changed" }),
          el("button", { class: "iconbtn", type: "button", text: "Reset", on: { click: function () { set(page, key, undefined, def); refresh(); } } })]),
        el("div", { class: "colorpick" }, [pickr, hex])
      ]);
      function refresh() { var v = get(page, key, def); pickr.value = v.toLowerCase(); if (document.activeElement !== hex) hex.value = v.toUpperCase(); card.classList.toggle("is-changed", v.toLowerCase() !== def.toLowerCase()); }
      pickr.addEventListener("input", function () { set(page, key, pickr.value.toUpperCase(), def.toUpperCase()); refresh(); });
      hex.addEventListener("input", function () { var v = hex.value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) { set(page, key, v.toUpperCase(), def.toUpperCase()); refresh(); } });
      refresh();
      return card;
    });
    form.appendChild(section("Fonts", true, fontCards));
    form.appendChild(section("Colours", true, colorCards.concat([el("p", { class: "muted", text: "Each colour is swapped everywhere the site uses it: text, backgrounds, buttons and lines. Colours inside photos, videos and the 3D keychain stay as they are." })])));
  }

  function applyFilter() {
    var q = $("filter").value.trim().toLowerCase();
    document.querySelectorAll("#form .field").forEach(function (n) {
      var hay = (n.getAttribute("data-search") || "") + " " + (n.querySelector(".rich") ? n.querySelector(".rich").textContent.toLowerCase() : "");
      n.hidden = !!q && hay.indexOf(q) < 0;
    });
    document.querySelectorAll("#form .sec").forEach(function (s) {
      var any = !!s.querySelector(".field:not([hidden])");
      s.hidden = !!q && !any;
      if (q && any) s.open = true;
    });
  }

  // ---------- pages ----------
  function setPage(p, fromPreview) {
    cur = p;
    store("gmEditorPage", p);
    var meta = PAGE_BY_ID[p] || { label: p };
    $("page-title").textContent = meta.label;
    $("page-kind").textContent = meta.kind || "Page";
    document.querySelectorAll("#pages button").forEach(function (b) { b.setAttribute("aria-current", b.getAttribute("data-page") === p ? "page" : "false"); });
    $("filter").value = "";
    if (p !== "site" && p !== "theme" && shown !== p && !fromPreview) loadPreview(p);
    if (!shown) loadPreview("index");
    render();
  }

  function buildNav() {
    var nav = $("pages"); nav.innerHTML = "";
    PAGES.forEach(function (p) {
      if (p.group) { nav.appendChild(el("h4", { text: p.group })); return; }
      nav.appendChild(el("button", { type: "button", "data-page": p.id, on: { click: function () { setPage(p.id); } } }, [el("span", { text: p.label }), el("span", { class: "dot", hidden: true })]));
    });
  }

  async function publish() {
    var btn = $("publish-btn");
    var pages = dirtyPages();
    btn.disabled = true; btn.textContent = "Publishing…";
    var done = 0;
    try {
      for (var i = 0; i < pages.length; i++) {
        await rpc("save_site_content", { p_page: pages[i], p_data: work[pages[i]] || {} });
        pub[pages[i]] = clone(work[pages[i]]);
        done++;
      }
      try { localStorage.removeItem("gmSiteContent"); } catch (e) {}
      toast("Published. Visitors see it within a minute.");
    } catch (e) {
      if (e.missing) setupMissing();
      toast((done ? done + " of " + pages.length + " pages published. " : "") + (e.status === 403 || e.code === "42501" ? "This account can't publish." : e.message), true);
    }
    afterChange();
  }

  async function openHistory() {
    var page = cur === "site" || cur === "theme" ? cur : shown;
    var list = $("history-list");
    list.innerHTML = '<li class="muted">Loading…</li>';
    $("history").showModal();
    if (offline) { list.innerHTML = ""; list.appendChild(el("li", { class: "muted", text: "History needs a signed-in editor account." })); return; }
    try {
      var rows = (await rpc("list_site_content_history", { p_page: page })) || [];
      list.innerHTML = "";
      if (!rows.length) { list.appendChild(el("li", { class: "muted", text: "Nothing published for this page yet." })); return; }
      rows.forEach(function (r, i) {
        var when = new Date(r.saved_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
        list.appendChild(el("li", {}, [
          el("div", {}, [el("b", { text: when }), el("span", { class: "muted", text: " · " + (r.saved_by_name || "Unknown") + " · " + r.changes + " field" + (r.changes === 1 ? "" : "s") + (i === 0 ? " · live now" : "") })]),
          i === 0 ? null : el("button", { class: "btn btn--tiny btn--ghost", type: "button", text: "Restore", on: { click: async function () {
            if (!window.confirm("Put this version live again? Unpublished changes on this page are dropped.")) return;
            try {
              await rpc("restore_site_content", { p_id: r.id });
              await loadPublished();
              work[page] = clone(pub[page]);
              $("history").close(); render(); afterChange(); toast("Restored.");
            } catch (e) { toast(e.message, true); }
          } } })
        ]));
      });
    } catch (e) {
      list.innerHTML = "";
      list.appendChild(el("li", { class: "muted", text: e.missing ? "History needs the Supabase setup (supabase/01_website_editor.sql)." : e.message }));
    }
  }

  function setupMissing() {
    notice("<b>Supabase isn't set up for the editor yet.</b> You can look around, but publishing and uploads won't work until <code>supabase/01_website_editor.sql</code> has been run.");
  }

  async function loadPublished() {
    if (offline) { pub = {}; return; }
    try {
      var r = await rpc("get_site_content", {});
      pub = (r && r.pages) || {};
    } catch (e) { if (e.missing) setupMissing(); else toast(e.message, true); pub = {}; }
  }

  // ---------- start ----------
  function signOut(quiet) {
    session = null; me = null; store("gmEditorSession", null);
    $("app").hidden = true; $("signin").hidden = false;
    if (!quiet) toast("Signed out.");
  }

  async function startApp() {
    $("signin").hidden = true; $("app").hidden = false;
    notice(null);
    if (offline) {
      me = { can_edit: false, email: "" };
      $("who").textContent = "Not signed in";
      notice("<b>Look-around mode.</b> Changes show in the preview but can't be published. Connect Supabase in <code>assets/live-edit.js</code> and sign in to publish.");
    } else {
      try { me = await rpc("site_editor_me", {}); }
      catch (e) {
        if (e.missing) { setupMissing(); me = { can_edit: false, email: session.email }; }
        else if (/session/i.test(e.message)) return;
        else { toast(e.message, true); me = { can_edit: false, email: session.email }; }
      }
      $("who").textContent = me.name || me.email || session.email;
      if (!me.can_edit && !$("notice").innerHTML) notice("<b>This account can look but not publish.</b> Add its email to <code>site_editors</code> in Supabase to let it publish.");
    }
    await loadPublished();
    work = clone(pub);
    buildNav();
    var last = load("gmEditorPage");
    setPage(last && PAGE_BY_ID[last] ? last : "index");
  }

  $("signin-form").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var f = ev.target, err = $("signin-error"), btn = f.querySelector("button[type=submit]");
    err.hidden = true;
    if (!SB || !KEY) { err.textContent = "The editor isn't connected to Supabase yet."; err.hidden = false; return; }
    if (!f.email.value || !f.password.value) { err.textContent = "Enter your email and password."; err.hidden = false; return; }
    btn.disabled = true; btn.textContent = "Signing in…";
    try { await authCall("password", { email: f.email.value.trim(), password: f.password.value }); f.password.value = ""; offline = false; await startApp(); }
    catch (e) { err.textContent = e.message === "Failed to fetch" ? "Couldn't reach Supabase. Check the connection and try again." : e.message; err.hidden = false; }
    btn.disabled = false; btn.textContent = "Sign in";
  });
  $("look-around").addEventListener("click", function () { offline = true; startApp(); });
  $("signout").addEventListener("click", function () {
    if (changedCount() && !window.confirm("You have changes that aren't published. Sign out anyway?")) return;
    work = {}; signOut(false);
  });
  $("publish-btn").addEventListener("click", publish);
  $("discard-btn").addEventListener("click", function () {
    if (!window.confirm("Drop every unpublished change?")) return;
    work = clone(pub); render(); afterChange();
  });
  $("history-btn").addEventListener("click", openHistory);
  $("filter").addEventListener("input", applyFilter);
  $("reload-btn").addEventListener("click", function () { loadPreview(shown || "index"); });
  document.querySelectorAll("[data-mode]").forEach(function (b) {
    b.addEventListener("click", function () {
      pickMode = b.getAttribute("data-mode") === "pick";
      document.querySelectorAll("[data-mode]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      var f = $("preview"); if (f.contentWindow) f.contentWindow.postMessage({ gm: "mode", pick: pickMode }, location.origin);
    });
  });
  document.querySelectorAll("[data-size]").forEach(function (b) {
    b.addEventListener("click", function () {
      var w = b.getAttribute("data-size");
      $("preview").style.width = w;
      $("preview").parentNode.classList.toggle("is-device", w !== "100%");
      document.querySelectorAll("[data-size]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
    });
  });
  window.addEventListener("beforeunload", function (e) { if (changedCount()) { e.preventDefault(); e.returnValue = ""; } });

  if (!SB || !KEY) { $("signin-setup").hidden = false; }
  session = load("gmEditorSession");
  if (session && session.access && SB && KEY) startApp(); else $("signin").hidden = false;
})();
