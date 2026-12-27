"use strict";
/* =====================================================================
   Study Hub - shared cross-device progress sync.

   Optional and additive: if window.HUB_FIREBASE_CONFIG (see
   firebase-config.js) is empty, or the Firebase SDK failed to load
   (offline, blocked, not configured yet), every function here is a
   harmless no-op and each quest behaves exactly as it did before -
   localStorage only, single device.

   How it works: each device makes a sync code (STAR-XXXXX-XXXXX) and keeps
   it in localStorage. Entering the same code on another device links it to
   the same cloud document. There is no login: the code is the only lock on
   her progress, so it is long and random (45 random bits, last letter is a
   check letter that catches typing slips).
   Each quest's state is stored as an opaque JSON blob keyed by that quest's
   own STORAGE_KEY, so this file never needs to know the shape of any
   quest's data.

   Codes made before 27 Dec 2026 were a word and four digits, short enough
   to try them all. The first quest opened with such a code moves her
   progress to a new long code and empties the old document (see move()).
   For 30 days the old document says which code took over, so her other
   devices and the parent dashboard switch by themselves. Then that goes too.
   ===================================================================== */
var HubSync = (function () {
  var CODE_KEY = "hubSyncCode_v1", NEXT_KEY = "hubSyncNext_v1", OLD_KEY = "hubSyncOld_v1", MENDED_KEY = "hubSyncMended_v1";
  var HANDOVER_DAYS = 30;
  var ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   /* no 0, 1, I or O */
  var WAIT = 20000;   /* a tab closed in a hurry can keep the local database locked for some seconds */
  var WRONG = "That code isn't right. It looks like STAR-XXXXX-XXXXX. Copy it from the bottom of any quest on her other device. The old short codes no longer work.";
  var db = null, ready = false, memory = null, settled = null;
  /* paused: this device needs the new code. held: the move to a new code did not
     finish on this page load, so nothing is sent until the next one. */
  var paused = false, held = false;
  /* Pushes are held back until arm() is called - normally right after the
     first pull()'s merge decision on page load. Without this gate, the
     unconditional saveState() that every quest's boot sequence fires
     (e.g. dailyReset()'s "new day" check) would push a fresh device's
     blank state to Firestore in a race BEFORE the pull has a chance to
     bring down existing progress, clobbering it. */
  var armed = false;

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); return localStorage.getItem(k) === v; } catch (e) { return false; } }

  /* ---------- codes ---------- */
  function checkLetter(nine) {
    for (var h = 0, i = 0; i < nine.length; i++) h = (h * 5 + ABC.indexOf(nine.charAt(i)) + 1) % 32;
    return ABC.charAt(h);
  }
  function dress(ten) { return "STAR-" + ten.slice(0, 5) + "-" + ten.slice(5); }
  function randomCode() {
    var a = new Uint8Array(9), s = "";
    crypto.getRandomValues(a);
    for (var i = 0; i < a.length; i++) s += ABC.charAt(a[i] % 32);
    return dress(s + checkLetter(s));
  }
  /* What she typed as a proper code, or null. Case, spaces and dashes don't matter. */
  function clean(c) {
    c = String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c.length === 14 && c.indexOf("STAR") === 0) c = c.slice(4);
    if (c.length !== 10) return null;
    for (var i = 0; i < 10; i++) if (ABC.indexOf(c.charAt(i)) < 0) return null;
    return checkLetter(c.slice(0, 9)) === c.charAt(9) ? dress(c) : null;
  }
  function strong(c) { return !!c && clean(c) === c; }
  function getCode() {
    var c = get(CODE_KEY) || memory;
    if (!c) { c = randomCode(); set(CODE_KEY, c); }
    memory = c;
    return c;
  }
  function setCode(c) {
    c = clean(c);
    if (!c) return false;
    memory = c;
    set(CODE_KEY, c);
    return true;
  }

  function init() {
    if (ready) return true;
    var cfg = window.HUB_FIREBASE_CONFIG;
    /* Without hub-id.js the old code can't be read. Starting anyway would give this device a second identity. */
    if (!window.HubId || !cfg || !cfg.apiKey || typeof firebase === "undefined" || !window.crypto) return false;
    try {
      if (!firebase.apps.length) firebase.initializeApp(cfg);
      db = firebase.firestore();
      try { db.enablePersistence({ synchronizeTabs: true }).catch(function () {}); } catch (e) {}
      ready = true;
    } catch (e) { ready = false; }
    return ready;
  }
  function isReady() { return ready && !paused && !held; }

  /* ---------- leaving an old short code ---------- */
  function swapText(from, to) {
    var walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n;
    while ((n = walk.nextNode())) if (n.nodeValue.indexOf(from) >= 0) n.nodeValue = n.nodeValue.split(from).join(to);
  }
  function rememberOld(code, on) { set(OLD_KEY, JSON.stringify({ code: code, on: on })); set(MENDED_KEY, "1"); }
  function adopt(from, to, on) {
    memory = to;
    set(CODE_KEY, to);
    HubId.replaceCode(from, to);
    if (on) rememberOld(from, on);
    swapText(from, to);
  }
  function pause(from) {
    if (strong(get(CODE_KEY))) { memory = get(CODE_KEY); return; }   /* another tab has just finished the move */
    paused = true;
    swapText(from, "paused");
    showNote();
  }
  /* In one step on the server: copy her whole document to a new code and leave only
     { movedOn, to } under the old one. If another device has moved it already, follow
     its "to". The new code is written down on this device first, so a move cut off
     half way is picked up on the next load, and two tabs opened together end up with
     the same code. */
  function move() {
    var from = getCode(), mine = strong(get(NEXT_KEY)) ? get(NEXT_KEY) : randomCode();
    if (!set(NEXT_KEY, mine)) return Promise.resolve();
    var docs = db.collection("progress"), a = docs.doc(from), b = docs.doc(mine), today = new Date().toISOString().slice(0, 10);
    return db.waitForPendingWrites().then(function () {
      return db.runTransaction(function (tx) {
        return tx.get(b).then(function (nw) {
          if (nw.exists) return { to: mine, on: today };
          return tx.get(a).then(function (old) {
            var d = old.exists ? old.data() : null;
            if (!d) return { to: mine };
            if (!d.movedOn) {
              tx.set(b, HubId.tidyDoc(d));
              tx.set(a, { movedOn: today, to: mine });
              return { to: mine, on: today };
            }
            var left = strong(d.to) ? { movedOn: d.movedOn, to: d.to } : { movedOn: d.movedOn };
            /* An old page may have written progress here since. That device keeps its own copy. */
            if (Object.keys(d).length > Object.keys(left).length) tx.set(a, left);
            return { to: left.to, on: d.movedOn };
          });
        });
      });
    }).catch(function (e) {
      if (!e || e.code !== "permission-denied") throw e;
      /* The database no longer opens short codes at all. */
      return b.get({ source: "server" }).then(function (nw) { return { to: nw.exists && mine }; });
    }).then(function (r) { if (r.to) adopt(from, r.to, r.on); else pause(from); });
  }
  /* When the 30 days are over, the first device to come by removes the "to". */
  function closeOld() {
    var o = null;
    try { o = JSON.parse(get(OLD_KEY)); } catch (e) {}
    if (!o || !o.code || !(Date.now() - Date.parse(o.on) > HANDOVER_DAYS * 864e5)) return;
    function forget() { try { localStorage.removeItem(OLD_KEY); } catch (e) {} }
    db.collection("progress").doc(o.code).set({ movedOn: o.on }).then(forget, function (e) { if (e && e.code === "permission-denied") forget(); });
  }
  /* The first version of the move, live for one afternoon on 27 Dec 2026, left no "to"
     and forgot the old code. The browser's own copy of the database still has it, so the
     device that did the move adds the "to" once. */
  function mend() {
    var to = get(CODE_KEY);
    if (get(MENDED_KEY) || to !== get(NEXT_KEY)) return;
    var docs = db.collection("progress");
    docs.get({ source: "cache" }).then(function (known) {
      var jobs = [];
      known.forEach(function (k) {
        if (!/^[A-Z]{3,8}-\d{4}$/.test(k.id)) return;
        jobs.push(docs.doc(k.id).get({ source: "server" }).then(function (s) {
          var d = s.exists ? s.data() : null;
          if (!d || !d.movedOn || d.to) return;
          return docs.doc(k.id).set({ movedOn: d.movedOn, to: to }).then(function () { rememberOld(k.id, d.movedOn); });
        }));
      });
      return Promise.all(jobs);
    }).then(function () { set(MENDED_KEY, "1"); }).catch(function () {});
  }
  function settle() {
    if (!settled) {
      if (strong(getCode())) { closeOld(); mend(); }
      settled = strong(getCode()) || navigator.onLine === false ? Promise.resolve() : new Promise(function (done) {
        function giveUp() { held = true; done(); }
        var t = setTimeout(giveUp, WAIT);
        Promise.resolve().then(move).then(function () { clearTimeout(t); done(); }, function () { clearTimeout(t); giveUp(); });
      });
    }
    return settled;
  }
  function showNote() {
    if (document.getElementById("hubSyncNote")) return;
    var box = document.createElement("div"), btn = "font:700 15px system-ui,sans-serif;min-height:44px;padding:0 16px;border:0;border-radius:10px;cursor:pointer;";
    box.id = "hubSyncNote";
    box.style.cssText = "position:relative;z-index:9999;box-sizing:border-box;width:calc(100% - 20px);max-width:560px;margin:10px auto;padding:14px 16px;border:2px solid #E0B43A;border-radius:14px;background:#FFF8E1;color:#3A2E00;font:500 15px/1.5 system-ui,sans-serif;text-align:left";
    box.innerHTML = '<b>Sync is paused on this device.</b> Her progress here is safe. The sync code is now longer and safer: open any quest on her main device, find the code at the bottom and type it here.' +
      '<div style="display:flex;gap:8px;margin-top:10px"><input type="text" aria-label="New sync code" placeholder="STAR-XXXXX-XXXXX" autocapitalize="characters" autocomplete="off" spellcheck="false" style="flex:1;min-width:0;box-sizing:border-box;min-height:44px;padding:0 12px;border:2px solid #B08A1E;border-radius:10px;background:#fff;color:#3A2E00;font:600 16px system-ui,sans-serif">' +
      '<button type="button" style="' + btn + 'background:#3A2E00;color:#fff">Link</button></div>' +
      '<div data-msg role="alert" style="color:#A3121F;font-weight:600"></div>' +
      '<details style="margin-top:8px"><summary style="cursor:pointer;min-height:32px">No device shows a new code?</summary>Then start one here and type it into her other devices. <button type="button" data-new style="' + btn + 'display:block;background:#F3DE9B;color:#3A2E00;margin-top:8px">Make a new code here</button></details>';
    var input = box.querySelector("input");
    function link() {
      if (setCode(input.value)) window.location.reload();
      else box.querySelector("[data-msg]").textContent = "That code isn't right. Check each letter; it looks like STAR-XXXXX-XXXXX.";
    }
    box.querySelector("button").onclick = link;
    input.onkeydown = function (e) { if (e.key === "Enter") link(); e.stopPropagation(); };
    box.querySelector("[data-new]").onclick = function () { setCode(randomCode()); window.location.reload(); };
    document.body.insertBefore(box, document.body.firstChild);
  }

  /* Returns a Promise resolving to the remote state object for `appKey`, or null. */
  function pull(appKey) {
    if (!ready) return Promise.resolve(null);
    return settle().then(function () {
      if (!isReady()) return null;
      var code = getCode();
      return db.collection("progress").doc(code).get().then(function (doc) {
        if (!doc.exists) return null;
        var data = strong(code) ? doc.data() : HubId.tidyDoc(doc.data());
        return (data && data[appKey]) ? data[appKey] : null;
      });
    }).catch(function () { return null; });
  }

  /* Fire-and-forget push of `stateObj` under `appKey`. Safe to call often -
     Firestore queues writes offline and syncs when back online.
     The quest's whole block is replaced (mergeFields), other quests' blocks are
     left alone. {merge:true} would merge field by field, so a mistake she had
     beaten and the quest had deleted stayed in the cloud copy for ever.
     FieldPath, not a plain string: some keys contain dots (mq.computers.wt2.v1). */
  function push(appKey, stateObj) {
    if (!isReady() || !armed) return;
    var payload = {};
    payload[appKey] = stateObj;
    db.collection("progress").doc(getCode()).set(payload, { mergeFields: [new firebase.firestore.FieldPath(appKey)] }).catch(function () {});
  }

  /* Call once the initial pull() has resolved and the merge decision (keep
     local vs. adopt remote) has been made. Until then, push() is a no-op. */
  function arm() { armed = true; }

  return {
    init: init,
    getCode: getCode,
    setCode: setCode,
    randomCode: randomCode,
    pull: pull,
    push: push,
    arm: arm,
    isReady: isReady,
    WRONG: WRONG
  };
})();

/* ---------- shared footer UI: wires up #syncRow / #syncCodeLabel / #syncChangeBtn
   if present on the page. Call HubSync.attachUI() once DOM is ready. ---------- */
HubSync.attachUI = function () {
  var row = document.getElementById("syncRow");
  var label = document.getElementById("syncCodeLabel");
  var changeBtn = document.getElementById("syncChangeBtn");
  if (!row || !label || !changeBtn) return;
  if (!HubSync.isReady()) return;

  row.style.display = "flex";
  label.textContent = "Sync code: " + HubSync.getCode();
  label.onclick = function () {
    if (!HubSync.isReady()) return;
    var code = HubSync.getCode();
    var copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code);
        copied = true;
      }
    } catch (e) {}
    if (copied) {
      label.textContent = "Copied! " + code;
      setTimeout(function () { label.textContent = "Sync code: " + HubSync.getCode(); }, 1500);
    } else {
      window.prompt("Your sync code (copy it):", code);
    }
  };
  changeBtn.onclick = function () {
    var input = window.prompt("Enter the sync code from her other device (like STAR-XXXXX-XXXXX):");
    if (!input) return;
    if (HubSync.setCode(input)) {
      window.alert("Linked! Reloading to bring in progress from that code...");
      window.location.reload();
    } else {
      window.alert(HubSync.WRONG);
    }
  };
};
