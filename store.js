/* ============================================================================
   DormLink — state
   ----------------------------------------------------------------------------
   Everything that changes while the app is open: who you are, the RA's status,
   the active alert, resident noise reports, event RSVPs, the RA's own event
   changes, the room bookings you have prepared, and whether you have checked
   in at the muster point.

   Two kinds of writing live here, and the difference is deliberate.
   ANY RESIDENT may add a noise or seat report and may RSVP: those are the
   crowd-sourced parts and they are worth nothing if people cannot contribute.
   ONLY RA STAFF may post an alert, change the duty status, or add and cancel
   events, so `raMode` is gated behind the staff passcode in data.js and
   cannot be set any other way.

   This prototype keeps it in localStorage, which means it lives in ONE
   browser. Two phones do not see each other's reports. That is the main thing
   to replace when this stops being a prototype: see the "What to build next"
   section of the README.

   Reports expire after 45 minutes. A stale report is worse than none at all,
   so expiry is enforced on read rather than by a cleanup job.
   ============================================================================ */

window.DormLinkStore = (function () {
  'use strict';

  var KEY = 'dormlink.state.v3';
  var VERSION = 3;
  var REPORT_TTL_MIN = 45;

  var cache = null;
  var storageWorks = true;

  function cfg() { return window.DORMLINK || {}; }
  function minutesAgo(n) { return Date.now() - (n || 0) * 60000; }

  function freshState(keepProfile) {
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

    var fallback = cfg().resident || {};

    return {
      v: VERSION,
      profile: keepProfile || {
        room: fallback.room || '',
        floorId: fallback.floorId || '',
        onboarded: false
      },
      raMode: false,
      tourSeen: false,
      events: { added: [], cancelled: [] },
      bookings: [],
      status: {
        state: status.state || 'out_of_building',
        note: status.note || '',
        at: minutesAgo(status.minutesAgo)
      },
      alert: null,
      lastAllClear: null,
      checkIn: null,
      rsvps: {},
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

  /* ---- who you are ----------------------------------------------------- */

  function setProfile(patch) {
    var s = get();
    var p = s.profile || {};
    for (var k in patch) if (Object.prototype.hasOwnProperty.call(patch, k)) p[k] = patch[k];
    s.profile = p;
    return persist(s);
  }

  /* ---- RA status ------------------------------------------------------- */

  function setStatus(stateId, note) {
    var s = get();
    s.status = {
      state: stateId,
      note: note === undefined ? s.status.note : (note || ''),
      at: Date.now()
    };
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
    s.checkIn = null;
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
    s.checkIn = null;
    return persist(s);
  }

  /* ---- muster point check-in ------------------------------------------- */

  function checkIn() {
    var s = get();
    s.checkIn = { at: Date.now(), room: (s.profile || {}).room || '' };
    return persist(s);
  }

  function clearCheckIn() {
    var s = get();
    s.checkIn = null;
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

  /* ---- events ----------------------------------------------------------
     RSVP is open to every resident. Adding and cancelling are RA-only, and
     each of those functions refuses unless RA mode is on. ----------------- */

  function toggleRsvp(eventId) {
    var s = get();
    s.rsvps = s.rsvps || {};
    if (s.rsvps[eventId]) delete s.rsvps[eventId];
    else s.rsvps[eventId] = Date.now();
    return persist(s);
  }

  function isGoing(eventId) {
    return !!(get().rsvps || {})[eventId];
  }

  function eventStore() {
    var s = get();
    if (!s.events) s.events = { added: [], cancelled: [] };
    if (!s.events.added) s.events.added = [];
    if (!s.events.cancelled) s.events.cancelled = [];
    return s.events;
  }

  function addedEvents() { return eventStore().added.slice(); }

  function isCancelled(eventId) {
    return eventStore().cancelled.indexOf(eventId) !== -1;
  }

  /* RA only. Returns the new event, or null if the caller is not staff. */
  function addEvent(input) {
    var s = get();
    if (!s.raMode) return null;
    var ev = {
      id: 'ra' + Date.now(),
      date: input.date,
      time: input.time,
      title: input.title,
      where: input.where || '',
      hostId: input.hostId || '',
      scope: input.scope || 'Hall-wide',
      note: input.note || '',
      going: 0,
      postedBy: input.postedBy || '',
      postedAt: Date.now()
    };
    eventStore().added.push(ev);
    persist(s);
    return ev;
  }

  /* RA only. Cancelling hides a seeded event; added events are removed. */
  function cancelEvent(eventId) {
    var s = get();
    if (!s.raMode) return false;
    var store = eventStore();
    var before = store.added.length;
    store.added = store.added.filter(function (e) { return e.id !== eventId; });
    if (store.added.length === before && store.cancelled.indexOf(eventId) === -1) {
      store.cancelled.push(eventId);
    }
    if (s.rsvps) delete s.rsvps[eventId];
    persist(s);
    return true;
  }

  function restoreEvent(eventId) {
    var s = get();
    if (!s.raMode) return false;
    var store = eventStore();
    store.cancelled = store.cancelled.filter(function (id) { return id !== eventId; });
    persist(s);
    return true;
  }

  /* ---- room bookings prepared through Outlook --------------------------
     The app cannot read a university calendar, so it cannot know whether a
     booking was accepted. It records what you handed to Outlook so it can
     remind you to check for the reply. ------------------------------------ */

  function bookings() {
    var s = get();
    if (!s.bookings) s.bookings = [];
    // Anything that started more than twelve hours ago is no longer pending.
    var cutoff = Date.now() - 12 * 60 * 60000;
    s.bookings = s.bookings.filter(function (b) { return b.at >= cutoff; });
    return s.bookings;
  }

  function addBooking(input) {
    var s = get();
    bookings().push({
      id: 'b' + Date.now(),
      spaceId: input.spaceId,
      location: input.location,
      startISO: input.startISO,
      minutes: input.minutes,
      at: Date.now(),
      confirmed: null
    });
    return persist(s);
  }

  function setBookingResult(id, confirmed) {
    var s = get();
    bookings().forEach(function (b) { if (b.id === id) b.confirmed = confirmed; });
    return persist(s);
  }

  function forgetBooking(id) {
    var s = get();
    s.bookings = bookings().filter(function (b) { return b.id !== id; });
    return persist(s);
  }

  /* ---- staff access -----------------------------------------------------
     The single door into RA mode. A resident cannot turn it on without the
     passcode from data.js, and every RA-only write checks `raMode`.

     In a real deployment this is replaced by your university login and the
     check happens on a server, not here. --------------------------------- */

  function raUnlock(code) {
    var expected = String(((cfg().staffAccess || {}).passcode) || '');
    if (!expected || String(code || '').trim() !== expected) return false;
    var s = get();
    s.raMode = true;
    persist(s);
    return true;
  }

  function raLock() {
    var s = get();
    s.raMode = false;
    persist(s);
    return true;
  }

  function isRa() { return !!get().raMode; }

  /* ---- misc ------------------------------------------------------------ */

  function setTourSeen(seen) {
    var s = get();
    s.tourSeen = !!seen;
    return persist(s);
  }

  function reset(keepProfile) {
    var profile = keepProfile ? get().profile : null;
    cache = null;
    try { window.localStorage.removeItem(KEY); } catch (e) { storageWorks = false; }
    return persist(freshState(profile));
  }

  return {
    get: get,
    setProfile: setProfile,
    setStatus: setStatus,
    postAlert: postAlert,
    addUpdate: addUpdate,
    clearAlert: clearAlert,
    checkIn: checkIn,
    clearCheckIn: clearCheckIn,
    liveReports: liveReports,
    reportsFor: reportsFor,
    latestFor: latestFor,
    addReport: addReport,
    toggleRsvp: toggleRsvp,
    isGoing: isGoing,
    addedEvents: addedEvents,
    isCancelled: isCancelled,
    addEvent: addEvent,
    cancelEvent: cancelEvent,
    restoreEvent: restoreEvent,
    bookings: bookings,
    addBooking: addBooking,
    setBookingResult: setBookingResult,
    forgetBooking: forgetBooking,
    raUnlock: raUnlock,
    raLock: raLock,
    isRa: isRa,
    setTourSeen: setTourSeen,
    reset: reset,
    reportTtlMinutes: REPORT_TTL_MIN,
    storageWorks: function () { return storageWorks; }
  };
})();
