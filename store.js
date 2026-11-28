/* ============================================================================
   DormLink — state
   ----------------------------------------------------------------------------
   Everything that changes while the app is open: the RA's status, the active
   alert, and resident noise reports.

   This prototype keeps it in localStorage, which means it lives in ONE
   browser. Two phones do not see each other's reports. That is the main thing
   to replace when this stops being a prototype: see the "What to build next"
   section of the README.

   Reports expire after 45 minutes. A stale report is worse than none at all,
   so expiry is enforced on read rather than by a cleanup job.
   ============================================================================ */

window.DormLinkStore = (function () {
  'use strict';

  var KEY = 'dormlink.state.v1';
  var VERSION = 1;
  var REPORT_TTL_MIN = 45;

  var cache = null;
  var storageWorks = true;

  function cfg() { return window.DORMLINK || {}; }
  function minutesAgo(n) { return Date.now() - (n || 0) * 60000; }

  function freshState() {
    var demo = cfg().demo || {};
    var status = demo.status || {};
    var reports = (demo.reports || []).map(function (r, i) {
      return {
        id: 'seed' + i,
        spaceId: r.spaceId,
        noise: r.noise,
        seatsOpen: r.seatsOpen,
        at: minutesAgo(r.minutesAgo)
      };
    });

    return {
      v: VERSION,
      raMode: false,
      status: {
        state: status.state || 'out_of_building',
        note: status.note || '',
        at: minutesAgo(status.minutesAgo)
      },
      alert: null,
      lastAllClear: null,
      reports: reports,
      seededAt: Date.now()
    };
  }

  function readStored() {
    try {
      var raw = window.localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      storageWorks = false;
      return null;
    }
  }

  function persist(state) {
    cache = state;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      storageWorks = false;
    }
    return state;
  }

  function get() {
    if (cache) return cache;
    var stored = readStored();
    if (!stored || stored.v !== VERSION) return persist(freshState());
    cache = stored;
    return cache;
  }

  /* ---- RA status ------------------------------------------------------- */

  function setStatus(stateId, note) {
    var s = get();
    s.status = { state: stateId, note: note || '', at: Date.now() };
    return persist(s);
  }

  /* ---- alerts ---------------------------------------------------------- */

  function template(id) {
    var list = cfg().alertTemplates || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0];
  }

  function postAlert(input) {
    var t = template(input.templateId);
    var s = get();
    s.alert = {
      templateId: t.id,
      headline: t.headline,
      severity: t.severity,
      evacuate: !!t.evacuate,
      instruction: t.instruction,
      location: input.location || '',
      detail: input.detail || '',
      postedBy: input.postedBy || '',
      at: Date.now(),
      updates: [{ at: Date.now(), text: 'Alert posted.', by: input.postedBy || '' }]
    };
    return persist(s);
  }

  function addUpdate(text, by) {
    var s = get();
    if (!s.alert) return s;
    s.alert.updates = s.alert.updates || [];
    s.alert.updates.push({ at: Date.now(), text: text, by: by || '' });
    return persist(s);
  }

  function clearAlert(by) {
    var s = get();
    if (!s.alert) return s;
    s.lastAllClear = {
      at: Date.now(),
      headline: s.alert.headline,
      severity: s.alert.severity,
      by: by || ''
    };
    s.alert = null;
    return persist(s);
  }

  /* ---- noise and seat reports ------------------------------------------ */

  function liveReports() {
    var cutoff = Date.now() - REPORT_TTL_MIN * 60000;
    return get().reports.filter(function (r) { return r.at >= cutoff; });
  }

  function reportsFor(spaceId) {
    return liveReports()
      .filter(function (r) { return r.spaceId === spaceId; })
      .sort(function (a, b) { return b.at - a.at; });
  }

  function latestFor(spaceId) {
    var list = reportsFor(spaceId);
    return list.length ? list[0] : null;
  }

  function addReport(spaceId, noise, seatsOpen) {
    var s = get();
    s.reports.push({
      id: 'r' + Date.now(),
      spaceId: spaceId,
      noise: noise,
      seatsOpen: typeof seatsOpen === 'number' ? seatsOpen : null,
      at: Date.now()
    });
    // Keep the list from growing without bound in a long-lived browser.
    var cutoff = Date.now() - 6 * 60 * 60000;
    s.reports = s.reports.filter(function (r) { return r.at >= cutoff; });
    return persist(s);
  }

  /* ---- misc ------------------------------------------------------------ */

  function setRaMode(on) {
    var s = get();
    s.raMode = !!on;
    return persist(s);
  }

  function reset() {
    cache = null;
    try { window.localStorage.removeItem(KEY); } catch (e) { storageWorks = false; }
    return get();
  }

  return {
    get: get,
    setStatus: setStatus,
    postAlert: postAlert,
    addUpdate: addUpdate,
    clearAlert: clearAlert,
    liveReports: liveReports,
    reportsFor: reportsFor,
    latestFor: latestFor,
    addReport: addReport,
    setRaMode: setRaMode,
    reset: reset,
    reportTtlMinutes: REPORT_TTL_MIN,
    storageWorks: function () { return storageWorks; }
  };
})();
