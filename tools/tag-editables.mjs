// Marks everything the website editor can change with a data-e="…" id, written into the HTML.
//
//   node tools/tag-editables.mjs            tag every page in site/ (only untagged elements)
//   node tools/tag-editables.mjs --check    report what would change, write nothing
//
// Ids are stored in Supabase with every published edit, so once an element has an id it must
// keep it: the script never renames or moves an existing id, it only adds ids to new elements.
// Ids starting with "@" (the shared header and footer) are site-wide: one edit changes every page.
//
// Needs parse5:  npm i --no-save parse5   (from the repo root; node_modules is git-ignored)

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.PARSE5_FROM || import.meta.url);
const { parse } = require("parse5");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "site");
const CHECK = process.argv.includes("--check");

// Elements whose subtree is never editable.
const SKIP = new Set(["script", "style", "svg", "noscript", "template", "head", "canvas", "select", "iframe", "textarea", "input", "math"]);
// Inline formatting the editor keeps inside a piece of text.
const FORMAT = new Set(["em", "strong", "b", "i", "br", "span", "small", "sup", "sub"]);
// Icons that may sit next to a button's label.
const ICON = new Set(["svg", "img", "i", "span"]);

const attr = (n, k) => (n.attrs || []).find((a) => a.name === k)?.value;
const kids = (n) => n.childNodes || [];
const isEl = (n) => !!n.tagName;
const isText = (n) => n.nodeName === "#text";
const hasWords = (s) => /\S/.test(s || "");

function textOf(n) {
  if (isText(n)) return n.value;
  if (!isEl(n) || SKIP.has(n.tagName)) return "";
  return kids(n).map(textOf).join("");
}
function skipped(n) {
  return SKIP.has(n.tagName) || attr(n, "aria-hidden") === "true" || attr(n, "data-e-skip") !== undefined;
}
// A span counts as formatting only when it carries nothing but a class (scripts hook onto data-* and ids).
function formatOk(n) {
  if (!FORMAT.has(n.tagName)) return false;
  return (n.attrs || []).every((a) => a.name === "class");
}
// Text made only of words and inline formatting: edited as a whole.
function textLeaf(n) {
  if (!hasWords(textOf(n))) return false;
  const ok = (c) => !isEl(c) || (formatOk(c) && kids(c).every(ok));
  return kids(n).every(ok);
}
// A link or button with one run of words plus icons: only the words are edited.
function labelLeaf(n) {
  if (!["a", "button"].includes(n.tagName)) return false;
  let runs = 0;
  for (const c of kids(n)) {
    if (isText(c)) { if (hasWords(c.value)) runs++; }
    else if (isEl(c)) { if (!ICON.has(c.tagName) || hasWords(textOf(c))) return false; }
  }
  return runs === 1;
}

function slug(s) {
  return String(s || "").toLowerCase().replace(/&[a-z]+;/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24);
}

function tagFile(file) {
  const src = fs.readFileSync(file, "utf8");
  const doc = parse(src, { sourceCodeLocationInfo: true });
  const used = new Set();
  const inserts = []; // [offset, text]
  const counters = {};
  let existing = 0;

  // Collect ids already in the file so new ones never collide.
  (function collect(n) { if (isEl(n) && attr(n, "data-e")) { used.add(attr(n, "data-e")); existing++; } kids(n).forEach(collect); })(doc);

  const name = (a) => slug(attr(a, "id")) || slug(attr(a, "aria-label")) || slug((attr(a, "class") || "").split(/\s+/)[0]) || a.tagName;
  function scopeName(stack) {
    // The shared header, footer and phone menu are site-wide wherever the element sits inside them.
    for (const a of stack) {
      const cls = (attr(a, "class") || "").split(/\s+/);
      if (a.tagName === "header" && cls.includes("nav") && !cls.includes("nav--centre")) return { name: "nav", site: true };
      if (a.tagName === "footer" && cls.includes("sf")) return { name: "footer", site: true };
      if (attr(a, "id") === "mpanel") return { name: "menu", site: true };
    }
    // Otherwise the outermost section (or header, footer, article) names the id, e.g. "about.h1".
    const outer = stack.find((a) => ["section", "header", "footer", "article", "aside"].includes(a.tagName));
    if (outer) return { name: name(outer), site: false };
    for (let i = stack.length - 1; i >= 0; i--) if (stack[i].tagName === "main" || attr(stack[i], "id")) return { name: name(stack[i]), site: false };
    return { name: "page", site: false };
  }

  function add(n, kind, stack) {
    if (attr(n, "data-e")) return;
    const sc = scopeName(stack);
    const base = (sc.site ? "@" : "") + sc.name + "." + kind;
    let i = counters[base] || 0, id;
    do { i++; id = base + i; } while (used.has(id));
    counters[base] = i;
    used.add(id);
    const st = n.sourceCodeLocation && n.sourceCodeLocation.startTag;
    if (!st) return;
    const end = st.endOffset;
    const close = src.slice(end - 2, end) === "/>" ? end - 2 : end - 1;
    inserts.push([close, ` data-e="${id}"`]);
  }

  const KIND = { h1: "h", h2: "h", h3: "h", h4: "h", h5: "h", h6: "h", p: "p", li: "li", a: "a", button: "b", blockquote: "q", figcaption: "c" };

  function walk(n, stack) {
    if (!isEl(n)) { kids(n).forEach((c) => walk(c, stack)); return; }
    if (skipped(n)) return;
    const tag = n.tagName;
    if (tag === "img") { add(n, "img", stack); return; }
    if (tag === "video") { add(n, "vid", stack); return; }
    if (tag !== "body" && tag !== "html" && !FORMAT.has(tag) && (textLeaf(n) || labelLeaf(n))) {
      add(n, KIND[tag] || "t", stack);
      return;
    }
    // A link whose content isn't text (a logo, a card) still gets its address edited.
    if (tag === "a" && attr(n, "href")) add(n, "a", stack);
    // Inline formatting that sits loose in a block (e.g. a span between divs) is text on its own.
    if (FORMAT.has(tag) && tag !== "br" && textLeaf(n) && (n.attrs || []).every((a) => a.name === "class")) { add(n, "t", stack); return; }
    kids(n).forEach((c) => walk(c, stack.concat([n])));
  }
  walk(doc, []);

  inserts.sort((a, b) => b[0] - a[0]);
  let out = src;
  for (const [at, text] of inserts) out = out.slice(0, at) + text + out.slice(at);
  if (!CHECK && inserts.length) fs.writeFileSync(file, out);
  return { added: inserts.length, existing };
}

const pages = fs.readdirSync(ROOT).filter((f) => f.endsWith(".html")).sort();
for (const f of pages) {
  const r = tagFile(path.join(ROOT, f));
  console.log(`${f.padEnd(24)} ${String(r.added).padStart(4)} new ${String(r.existing).padStart(4)} already tagged`);
}
