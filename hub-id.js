"use strict";
/* =====================================================================
   Study Hub - who this device belongs to.

   This repo and its site are public, so the child's name, school and town
   are never written in any file here. Her name lives on her own devices
   only (localStorage, hubName_v1) and pages ask for it:
     HubId.name()          "Champ" until a name is known on this device
     HubId.own()           "Name's " with a trailing space, or ""
     <span data-kid></span>, <span data-kid-own></span>   filled on load

   Until Dec 2026 the storage keys themselves carried a name. On every load
   this file copies those old saves to the hub_... keys. The old ones stay
   on the device, untouched, as the safety copy.

   Load it FIRST in <head>, before anything that reads a hub_... key.
   ===================================================================== */
var HubId = (function () {
  /* Quests that had an old key. New quests simply start with a hub_... key;
     they do not belong in this list. */
  var QUESTS = ["daily_all", "maths_daily", "cs", "cs_midterm", "cs_wt3", "eng", "eng_midterm",
    "english_wt3", "hindi_wt3", "maths_midterm", "maths_wt3", "sanskrit_rev1", "sanskrit_u2", "sci",
    "science_midterm", "science_wt3", "science_wt4", "special_ops_nov28", "sst_wt3"];
  var OLD_KEY = new RegExp("^([a-z]+)_(" + QUESTS.join("|") + ")_v1$");
  var IN_TEXT = new RegExp("\\b([a-z]+)_(" + QUESTS.join("|") + ")_v1(?![A-Za-z0-9_])", "g");
  var OLD_CODE = /^([a-z]+)(SyncCode_v1|ParentDashLastCode_v1)$/;
  var NAME = "hubName_v1", MOVED = "hubMoved_v1", NOBODY = "Champ", MAX = 20;

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); return localStorage.getItem(k) === v; } catch (e) { return false; } }
  function keys() {
    var out = [], i;
    try { for (i = 0; i < localStorage.length; i++) out.push(localStorage.key(i)); } catch (e) {}
    return out;
  }
  function parse(s) { try { return JSON.parse(s); } catch (e) { return null; } }

  /* ---------- old key names to new ones ---------- */
  function newKey(k) {
    var m = OLD_KEY.exec(k);
    return m && m[1] !== "hub" ? "hub_" + m[2] + "_v1" : null;
  }
  function tidyText(s) { return s.replace(IN_TEXT, "hub_$2_v1"); }

  /* Which of two saves is further along: points, then time of the last save, then size. */
  function weight(v) {
    var o = typeof v === "string" ? parse(v) : v, size = (typeof v === "string" ? v : JSON.stringify(v) || "").length;
    function first(names) {
      for (var i = 0; o && i < names.length; i++) if (typeof o[names[i]] === "number") return o[names[i]];
      return 0;
    }
    return [first(["xp", "stars", "points"]), first(["updatedAt", "t"]), size];
  }
  function ahead(a, b) {
    var x = weight(a), y = weight(b);
    for (var i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
    return false;
  }
  /* A whole cloud document, with the old names replaced. */
  function tidyDoc(doc) {
    var out = {};
    Object.keys(doc || {}).forEach(function (k) {
      var to = newKey(k) || k, v = parse(tidyText(JSON.stringify(doc[k])));
      if (!Object.prototype.hasOwnProperty.call(out, to) || ahead(v, out[to])) out[to] = v;
    });
    return out;
  }

  /* ---------- this device's saves ---------- */
  function stamp(s) {
    for (var h = 5381, i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0;
    return s.length + "." + h.toString(36);
  }
  /* Each old save is carried over once. It is looked at again only if an old page,
     still open in another tab, has changed it since; then the better save wins.
     So a quest she resets stays reset. */
  function moveSaves() {
    var moved = parse(get(MOVED)) || {}, changed = false;
    keys().forEach(function (k) {
      var to = newKey(k), raw = to && get(k);
      if (!raw || moved[k] === stamp(raw)) return;
      var next = tidyText(raw), have = get(to);
      if ((have === null || ahead(next, have)) && !set(to, next)) return;   /* storage full: try again next time */
      moved[k] = stamp(raw);
      changed = true;
    });
    if (changed) set(MOVED, JSON.stringify(moved));
  }
  function moveCodes() {
    keys().forEach(function (k) {
      var m = OLD_CODE.exec(k), to = m && m[1] !== "hub" && "hub" + m[2];
      if (to && get(to) === null && get(k)) set(to, get(k));
    });
  }

  /* Everything on this device that remembers the old sync code learns the new one,
     so an old page still open in another tab keeps writing to the right place. */
  function replaceCode(from, to) {
    keys().forEach(function (k) { if (get(k) === from) set(k, to); });
  }

  /* ---------- her name ---------- */
  var typed = null;   /* kept in memory too, for a browser that blocks storage */
  function tidyName(s) {
    s = String(s || "");
    try { s = s.replace(new RegExp("[^\\p{L}\\p{M} -]", "gu"), ""); } catch (e) { s = s.replace(/[<>&"'`\\\/]/g, ""); }
    return s.replace(/\s+/g, " ").trim().slice(0, MAX).trim();
  }
  function nameFromOldKeys() {
    var found = "";
    keys().forEach(function (k) {
      var q = OLD_KEY.exec(k), m = q && !/^sanskrit/.test(q[2]) ? q : OLD_CODE.exec(k);
      if (!found && m && m[1] !== "hub") found = m[1].charAt(0).toUpperCase() + m[1].slice(1);
    });
    return found;
  }
  function known() {
    var n = typed === null ? get(NAME) : typed;
    return tidyName(n === null ? nameFromOldKeys() : n);
  }
  function name() { return known() || NOBODY; }
  function own() { return known() ? known() + "\u2019s " : ""; }
  function setName(s) { typed = tidyName(s); set(NAME, typed); fill(); }
  function fill() {
    [["[data-kid]", name()], ["[data-kid-own]", own()]].forEach(function (p) {
      Array.prototype.forEach.call(document.querySelectorAll(p[0]), function (el) { el.textContent = p[1]; });
    });
  }

  moveSaves();
  moveCodes();
  if (get(NAME) === null && nameFromOldKeys()) set(NAME, nameFromOldKeys());
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fill); else fill();

  return { name: name, own: own, known: known, setName: setName, fill: fill, tidyDoc: tidyDoc, replaceCode: replaceCode };
})();
