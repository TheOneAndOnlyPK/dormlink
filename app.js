/* ============================================================================
   DormLink — screens, flows and routing
   ----------------------------------------------------------------------------
   Plain scripts, no build step and no framework, so the app runs by opening
   index.html and can be hosted anywhere that serves static files.

   The app is organised around TASKS rather than pages. Tabs hold reference
   screens; anything you actually do happens in a flow, which runs in a sheet
   over the top: get help, report a space, find a seat, evacuate, set up.

   Routes are hash fragments: #now #alert #oncall #exits #study #events #settings
   ============================================================================ */

(function () {
  'use strict';

  var Store = window.DormLinkStore;
  var THEME_KEY = 'dormlink.theme';

  function C() { return window.DORMLINK || {}; }

  /* ---------------------------------------------------------------- utils */

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

  function byId(id) { return document.getElementById(id); }
  function digits(s) { return String(s || '').replace(/[^\d]/g, ''); }
  function telHref(s) { return 'tel:' + digits(s); }
  function firstName(name) { return String(name || '').split(' ')[0]; }

  /* ---- dates ----------------------------------------------------------- */

  function startOfDay(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function today() { return startOfDay(new Date()); }
  function addDays(d, n) { var x = startOfDay(d); x.setDate(x.getDate() + n); return x; }
  function dayNumber(d) { return Math.round((startOfDay(d) - new Date(1970, 0, 1)) / 86400000); }
  function sameDay(a, b) { return dayNumber(a) === dayNumber(b); }

  function parseDate(s) {
    var p = String(s).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function isoDate(d) {
    var m = String(d.getMonth() + 1), day = String(d.getDate());
    return d.getFullYear() + '-' + (m.length < 2 ? '0' + m : m) + '-' + (day.length < 2 ? '0' + day : day);
  }

  var DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MON_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MON_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];

  function fmtDayShort(d) { return DOW_SHORT[d.getDay()] + ' ' + MON_SHORT[d.getMonth()] + ' ' + d.getDate(); }
  function fmtDayLong(d) { return DOW_LONG[d.getDay()] + ', ' + MON_SHORT[d.getMonth()] + ' ' + d.getDate(); }
  function fmtMonth(d) { return MON_LONG[d.getMonth()] + ' ' + d.getFullYear(); }

  function fmtClock(ts) {
    var d = new Date(ts), h = d.getHours(), m = d.getMinutes();
    var ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12; if (h === 0) h = 12;
    return h + ':' + (m < 10 ? '0' + m : m) + ' ' + ap;
  }

  function relTime(ts) {
    var mins = Math.round((Date.now() - ts) / 60000);
    if (mins < 1) return 'just now';
    if (mins === 1) return '1 min ago';
    if (mins < 60) return mins + ' min ago';
    var h = Math.floor(mins / 60), r = mins % 60;
    if (h < 24) return r ? h + ' hr ' + r + ' min ago' : (h === 1 ? '1 hr ago' : h + ' hrs ago');
    var days = Math.round(h / 24);
    return days === 1 ? 'yesterday' : days + ' days ago';
  }

  function elapsed(ts) {
    var mins = Math.round((Date.now() - ts) / 60000);
    if (mins < 1) return 'just started';
    if (mins < 60) return mins + ' min elapsed';
    var h = Math.floor(mins / 60), r = mins % 60;
    return h + ' hr ' + r + ' min elapsed';
  }

  function parseHHMM(s) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(s || ''));
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }

  function inQuietHours() {
    var b = C().building || {};
    var s = parseHHMM(b.quietHoursStart), e = parseHHMM(b.quietHoursEnd);
    if (s === null || e === null) return false;
    var now = new Date(), m = now.getHours() * 60 + now.getMinutes();
    return s > e ? (m >= s || m < e) : (m >= s && m < e);
  }

  /* ---- lookups --------------------------------------------------------- */

  function staffById(id) {
    var list = C().staff || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return { id: id, name: 'Unassigned', initials: '--', wing: '' };
  }

  function dutyStaffFor(date) {
    var cfg = C();
    var over = (cfg.scheduleOverrides || {})[isoDate(date)];
    if (over) return staffById(over);
    var rot = cfg.rotation || [];
    if (!rot.length) return staffById(null);
    var epoch = parseDate(cfg.rotationEpoch || isoDate(today()));
    var delta = dayNumber(date) - dayNumber(epoch);
    var idx = ((delta % rot.length) + rot.length) % rot.length;
    return staffById(rot[idx]);
  }

  function statusState(id) {
    var list = C().statusStates || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return { id: id, label: 'Unknown', raLabel: 'Unknown', tone: 'muted' };
  }

  function noiseLevel(id) {
    var list = C().noiseLevels || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* ---- the people an RA is responsible for ----------------------------- */

  function residentList() { return C().residents || []; }

  function residentById(id) {
    var list = residentList();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function oneOnOneCfg() { return C().oneOnOne || {}; }

  function purposeById(id) {
    var list = oneOnOneCfg().purposes || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function purposeLabel(id) {
    var p = purposeById(id);
    return p ? p.label : 'Check-in';
  }

  function initialsFor(name) {
    return String(name || '').split(/\s+/).slice(0, 2)
      .map(function (w) { return w.charAt(0); }).join('').toUpperCase();
  }

  function spaceById(id) {
    var list = C().studySpaces || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function floorById(id) {
    var list = C().floors || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0];
  }

  function stairByLetter(letter) {
    var list = C().stairs || [];
    for (var i = 0; i < list.length; i++) if (list[i].letter === letter) return list[i];
    return null;
  }

  function topicById(id) {
    var list = C().helpTopics || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* Events come from two places: the seeded list in data.js and whatever the
     RA on duty has added in this browser. Anything the RA has cancelled drops
     out of both. Residents never write to this list; they only RSVP. */
  function allEvents() {
    var seeded = (C().events || []).filter(function (ev) { return !Store.isCancelled(ev.id); });
    return seeded.concat(Store.addedEvents());
  }

  function cancelledEvents() {
    return (C().events || []).filter(function (ev) { return Store.isCancelled(ev.id); });
  }

  function eventById(id) {
    var list = allEvents();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function eventDate(ev) {
    return ev.date ? parseDate(ev.date) : addDays(today(), ev.dayOffset || 0);
  }

  function minutesOfDay(t) {
    var m = /^(\d+):(\d+)\s*(AM|PM)$/i.exec(String(t || '').trim());
    if (!m) return 0;
    var h = Number(m[1]) % 12;
    if (/PM/i.test(m[3])) h += 12;
    return h * 60 + Number(m[2]);
  }

  function eventsOn(date) {
    return allEvents()
      .filter(function (ev) { return sameDay(eventDate(ev), date); })
      .sort(function (a, b) { return minutesOfDay(a.time) - minutesOfDay(b.time); });
  }

  function upcomingEvents(n) {
    var now = today();
    return allEvents()
      .filter(function (ev) { return dayNumber(eventDate(ev)) >= dayNumber(now); })
      .sort(function (a, b) {
        var d = dayNumber(eventDate(a)) - dayNumber(eventDate(b));
        return d !== 0 ? d : minutesOfDay(a.time) - minutesOfDay(b.time);
      })
      .slice(0, n || 3);
  }

  function lastDrillText() {
    var b = C().building || {};
    if (typeof b.lastDrillDayOffset !== 'number') return null;
    var d = addDays(today(), b.lastDrillDayOffset);
    return MON_SHORT[d.getMonth()] + ' ' + d.getDate() + (b.lastDrillTime ? ', ' + b.lastDrillTime : '');
  }

  /* ---- who you are, and where that puts you ----------------------------
     Distances come from where the room sits along the corridor rather than a
     hand-entered table, so telling the app a different room personalises
     every exit on every screen. ------------------------------------------ */

  function profile() { return Store.get().profile || {}; }

  /* The one question every staff-only control asks. RA mode is only ever set
     by Store.raUnlock with the passcode from data.js, so a resident cannot
     reach a control behind this check. */
  function isRa() { return Store.isRa(); }
  function myRoom() { return profile().room || ''; }

  function roomInfo(room) {
    var d = digits(room);
    if (d.length < 3) return null;
    var floorId = d.slice(0, d.length - 2);
    var n = Number(d.slice(-2));
    var floor = floorById(floorId);
    if (!floor || !floor.roomRange) return null;
    var north = floor.roomRange.north, south = floor.roomRange.south;
    if (north && n >= north[0] && n <= north[1]) {
      return { floor: floor, floorId: floorId, side: 'north', index: n - north[0], number: d };
    }
    if (south && n >= south[0] && n <= south[1]) {
      return { floor: floor, floorId: floorId, side: 'south', index: n - south[0], number: d };
    }
    return null;
  }

  function exitDistances(room) {
    var info = roomInfo(room);
    var g = C().geometry || {};
    var pos = (g.stairPositions || {});
    var out = {};
    if (!info) return out;
    (C().stairs || []).forEach(function (st) {
      if (pos[st.side] === undefined) return;
      var feet = Math.abs(info.index - pos[st.side]) * (g.roomSpacingFeet || 32) + (g.baseFeet || 12);
      out[st.letter] = Math.max(5, Math.round(feet / 5) * 5);
    });
    return out;
  }

  function nearestExitStair(room) {
    var d = exitDistances(room);
    var best = null;
    (C().stairs || []).forEach(function (st) {
      if (st.kind !== 'exit' || d[st.letter] === undefined) return;
      if (!best || d[st.letter] < d[best.letter]) best = st;
    });
    return best;
  }

  function directionTo(stair, room) {
    var info = roomInfo(room);
    var pos = ((C().geometry || {}).stairPositions || {})[stair ? stair.side : ''];
    if (!info || pos === undefined) return 'Head for Stair ' + (stair ? stair.letter : '');
    return 'Out of your door, go ' + (pos < info.index ? 'west' : 'east') + ' to Stair ' + stair.letter;
  }

  function roomsOnFloor(floorId) {
    var floor = floorById(floorId);
    if (!floor || !floor.roomRange) return [];
    var out = [];
    ['south', 'north'].forEach(function (side) {
      var r = floor.roomRange[side];
      if (!r) return;
      for (var n = r[0]; n <= r[1]; n++) out.push(floor.id + String(n));
    });
    return out.sort();
  }

  function residentialFloors() {
    return (C().floors || []).filter(function (f) { return !!f.roomRange; });
  }

  /* ---- study space state ----------------------------------------------- */

  /* ---- bookable rooms, and handing a booking to Outlook ------------------
     The room is the event's LOCATION, not a guest on it. Nothing is sent to
     the room and nothing replies: the booking is the saved event, and the
     location string is what reserves it, so it has to match exactly.

     This app never talks to Exchange. It builds the event and hands it over,
     because that is all a page with no backend and no credentials can
     honestly do. Two handoffs: an Outlook-on-the-web compose link, and a
     downloadable .ics for Outlook desktop and Apple Calendar. ------------- */

  function bookingCfg() { return C().booking || {}; }

  function bookableSpaces() {
    return (C().studySpaces || []).filter(function (sp) { return !!sp.booking; });
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* Outlook reads these as local wall-clock time, which is what we want: the
     resident picked 7 PM and means 7 PM in the building. */
  function localStamp(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':00';
  }

  function icsStamp(d) {
    return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) +
      'T' + pad2(d.getHours()) + pad2(d.getMinutes()) + '00';
  }

  function bookingStart(dateStr, hhmm) {
    var d = parseDate(dateStr) || today();
    var parts = String(hhmm || '19:00').split(':');
    var out = new Date(d.getFullYear(), d.getMonth(), d.getDate(),
      Number(parts[0]) || 0, Number(parts[1]) || 0, 0, 0);
    return out;
  }

  function bookingEnd(start, minutes) {
    return new Date(start.getTime() + (minutes || 60) * 60000);
  }

  function bookingSubject(space) {
    return (C().building || {}).name + ' - ' + space.name;
  }

  function bookingBody(space, start, minutes) {
    var bk = space.booking || {};
    var lines = [
      'Room booking made through DormLink.',
      '',
      'Location: ' + bk.location,
      'Resident room: ' + (myRoom() || 'not set'),
      '',
      'Save this event with that location to hold the room.'
    ];
    return lines.join('\n');
  }

  /* One builder for every Outlook handoff in the app. `location` is a place
     on the event; `to` is only used where a real person is being invited,
     which is a one-to-one with a resident, never a room. */
  function composeLink(opts) {
    var base = bookingCfg().composeUrl || 'https://outlook.office.com/calendar/deeplink/compose';
    var q = [
      ['path', '/calendar/action/compose'],
      ['rru', 'addevent'],
      ['subject', opts.subject || ''],
      ['startdt', localStamp(opts.start)],
      ['enddt', localStamp(bookingEnd(opts.start, opts.minutes))],
      ['location', opts.location || ''],
      ['body', opts.body || ''],
      ['allday', 'false']
    ];
    if (opts.to) q.push(['to', opts.to]);
    return base + '?' + q.map(function (kv) {
      return encodeURIComponent(kv[0]) + '=' + encodeURIComponent(kv[1]);
    }).join('&');
  }

  /* The room booking: Outlook opens with the room already in the Location
     field, and saving the event holds it. */
  function outlookComposeUrl(space, start, minutes) {
    var bk = space.booking || {};
    return composeLink({
      subject: bookingSubject(space),
      start: start,
      minutes: minutes,
      location: bk.location || space.name,
      body: bookingBody(space, start, minutes)
    });
  }

  function icsText(space, start, minutes) {
    var bk = space.booking || {};
    var end = bookingEnd(start, minutes);
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//DormLink//Room booking//EN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:dormlink-' + Date.now() + '@' + (window.location.hostname || 'dormlink'),
      'DTSTAMP:' + icsStamp(new Date()),
      'DTSTART:' + icsStamp(start),
      'DTEND:' + icsStamp(end),
      'SUMMARY:' + bookingSubject(space),
      'LOCATION:' + (bk.location || space.name)
    ];
    lines.push('DESCRIPTION:' + bookingBody(space, start, minutes).replace(/\n/g, '\\n'));
    lines.push('END:VEVENT', 'END:VCALENDAR');
    // RFC 5545 wants CRLF, and Outlook desktop is fussy about it.
    return lines.join('\r\n') + '\r\n';
  }

  function downloadIcs(space, start, minutes) {
    var blob = new Blob([icsText(space, start, minutes)], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = String(space.id) + '-' + icsStamp(start) + '.ics';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function fmtTimeRange(start, minutes) {
    return fmtClock(start.getTime()) + ' to ' + fmtClock(bookingEnd(start, minutes).getTime());
  }

  function timeSlots(bk) {
    var out = [];
    for (var h = 7; h <= 23; h++) {
      out.push([pad2(h) + ':00', fmtClock(new Date(2000, 0, 1, h, 0).getTime())]);
      if (h < 23) out.push([pad2(h) + ':30', fmtClock(new Date(2000, 0, 1, h, 30).getTime())]);
    }
    return out;
  }

  function spaceState(space) {
    var reports = Store.reportsFor(space.id);
    var latest = reports.length ? reports[0] : null;
    return {
      space: space,
      reports: reports,
      latest: latest,
      level: latest ? noiseLevel(latest.noise) : null,
      seatsOpen: latest && typeof latest.seatsOpen === 'number' ? latest.seatsOpen : null
    };
  }

  function allSpaceStates() { return (C().studySpaces || []).map(spaceState); }

  function seatsText(x) {
    if (x.space.closed) return 'Closed';
    if (x.seatsOpen === null) return 'No recent report';
    if (x.seatsOpen === 0) return 'Full';
    return x.seatsOpen + ' of ' + x.space.seats + ' seats open';
  }

  /* Rank open spaces for "find me a seat".
     Quiet dominates: somewhere quiet with a few seats beats somewhere noisy
     with many, which is the whole reason you asked. Seats are a tiebreaker
     with diminishing returns, freshness a smaller one, and a space reported
     full is pushed down hard however quiet it is — you cannot sit there. */
  function rankedSpaces() {
    return allSpaceStates()
      .filter(function (x) { return !x.space.closed; })
      .map(function (x) {
        var noise = x.level ? x.level.score : 1.2;
        var seats = x.seatsOpen === null ? x.space.seats * 0.3 : x.seatsOpen;
        var ageMin = x.latest ? (Date.now() - x.latest.at) / 60000 : 999;
        var fresh = x.latest ? Math.max(0, 1 - ageMin / Store.reportTtlMinutes) : 0;
        x.score = (2 - noise) * 3 + Math.min(seats, 6) * 0.35 + fresh;
        if (x.seatsOpen === 0) x.score -= 4;
        return x;
      })
      .sort(function (a, b) { return b.score - a.score; });
  }

  function quietCount() {
    return allSpaceStates().filter(function (x) {
      return !x.space.closed && x.level && x.level.id === 'quiet';
    }).length;
  }

  function spaceReason(x) {
    var bits = [];
    bits.push(x.level ? x.level.label.toLowerCase() : 'not reported lately');
    if (x.seatsOpen !== null) bits.push(x.seatsOpen === 0 ? 'full' : x.seatsOpen + ' seats free');
    if (x.latest) bits.push('seen ' + relTime(x.latest.at));
    return bits.join(', ');
  }

  /* ------------------------------------------------------------ fragments */

  /* ---- reading the walk-out aloud ---------------------------------------
     In a stairwell with the alarm going, the phone is the thing you least
     want to be looking at. With this on, each step of the guide is spoken as
     it comes up, so the phone can stay in a hand at your side and your eyes
     can stay on the stairs.

     Browser speech is best-effort: it needs a voice installed, iOS starts it
     only from a tap, and a backgrounded tab may pause it. So every word
     spoken is on the screen as well, and the button does not appear at all
     where speechSynthesis is missing. The preference is remembered, because
     someone who turned it on during the drill wants it on for the real one. */

  var SPEAK_KEY = 'dormlink.speak';

  var Speech = {
    supported: function () {
      return typeof window.speechSynthesis !== 'undefined' &&
        typeof window.SpeechSynthesisUtterance !== 'undefined';
    },
    on: function () {
      if (!Speech.supported()) return false;
      try { return window.localStorage.getItem(SPEAK_KEY) === '1'; } catch (e) { return false; }
    },
    setOn: function (v) {
      try { window.localStorage.setItem(SPEAK_KEY, v ? '1' : '0'); } catch (e) { /* ignore */ }
      if (!v) Speech.stop();
    },
    stop: function () {
      if (!Speech.supported()) return;
      try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    },
    say: function (text) {
      if (!Speech.supported() || !text) return;
      Speech.stop();
      try {
        var u = new window.SpeechSynthesisUtterance(String(text));
        /* A shade under natural pace: these are directions, not prose, and
           they are being followed while walking. */
        u.rate = 0.95;
        u.lang = document.documentElement.lang || 'en-US';
        window.speechSynthesis.speak(u);
      } catch (e) { /* ignore */ }
    }
  };

  function icon(name, size) {
    var s = size || 20;
    var open = '<svg width="' + s + '" height="' + s + '" viewBox="0 0 20 20" fill="none" ' +
      'stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
    var paths = {
      help: '<circle cx="10" cy="10" r="7.2"/><path d="M8.1 7.9a1.95 1.95 0 1 1 2.6 1.85c-.5.2-.7.6-.7 1.1v.4M10 14.2h.01"/>',
      fire: '<path d="M10 2.8s3.4 3.1 3.4 6.1a3.4 3.4 0 0 1-6.8 0c0-1 .4-1.8.4-1.8s-1.6 1.9-1.6 4a5.6 5.6 0 0 0 11.2 0c0-4.3-6.6-8.3-6.6-8.3Z"/>',
      seat: '<path d="M4.5 12V6.2a1.7 1.7 0 0 1 3.4 0V12M12.1 12V6.2a1.7 1.7 0 0 1 3.4 0V12M3.4 12h13.2v2.4a1 1 0 0 1-1 1H4.4a1 1 0 0 1-1-1V12ZM5.6 15.4v1.8M14.4 15.4v1.8"/>',
      report: '<path d="M4.5 3.5h11a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H8l-3.5 3v-3h-.5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z"/><path d="M7 7h6M7 9.8h4"/>',
      phone: '<path d="M5.2 3.5h2.6l1.3 3.6-2 1.4a9.4 9.4 0 0 0 4.4 4.4l1.4-2 3.6 1.3v2.6a1.2 1.2 0 0 1-1.3 1.2A13.2 13.2 0 0 1 4 4.8 1.2 1.2 0 0 1 5.2 3.5Z"/>',
      exit: '<path d="M11.5 3H5.5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V7"/><path d="M8 10.5h5M11 8l2.5 2.5L11 13"/>',
      check: '<path d="M4.5 10.4l3.6 3.4 7.4-8"/>',
      warn: '<path d="M10 3.2 17.2 16H2.8L10 3.2Z"/><path d="M10 8.2v3.1M10 13.6h.01"/>',
      chevron: '<path d="M7.5 4.5 13 10l-5.5 5.5"/>',
      back: '<path d="M12.5 4.5 7 10l5.5 5.5"/>',
      pin: '<path d="M10 17.5s5.6-5 5.6-9A5.6 5.6 0 0 0 4.4 8.5c0 4 5.6 9 5.6 9Z"/><circle cx="10" cy="8.3" r="2.1"/>',
      calendar: '<rect x="3" y="5" width="14" height="12" rx="2"/><path d="M3 9h14M7 3v3M13 3v3"/>',
      lock: '<rect x="4.2" y="8.8" width="11.6" height="8" rx="1.6"/><path d="M7 8.8V6.6a3 3 0 0 1 6 0v2.2"/>',
      people: '<circle cx="7.6" cy="7.4" r="2.7"/><path d="M3 16.2a4.7 4.7 0 0 1 9.2 0"/><path d="M13.2 5.1a2.7 2.7 0 0 1 0 5.2M14.4 12.3a4.3 4.3 0 0 1 2.8 3.9"/>',
      note: '<path d="M5 3.4h7.4L16 7v9.6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4.4a1 1 0 0 1 1-1Z"/><path d="M12 3.6V7h3.6M7 10.4h6M7 13.2h4"/>',
      speaker: '<path d="M4 7.6h2.6L10.4 4.3v11.4L6.6 12.4H4a.8.8 0 0 1-.8-.8V8.4a.8.8 0 0 1 .8-.8Z"/><path d="M13.3 7.4a3.4 3.4 0 0 1 0 5.2M15.4 5.4a6.2 6.2 0 0 1 0 9.2"/>',
      clock: '<circle cx="10" cy="10" r="7.2"/><path d="M10 5.9V10l2.8 1.7"/>',
      book: '<path d="M12.6 3.4a4 4 0 0 0-3.8 5.2l-5.1 5.1v2.9h2.9v-1.8h1.8v-1.8h1.5l1.1-1.1a4 4 0 1 0 1.6-8.5Z"/><circle cx="13.6" cy="6.6" r="1"/>'
    };
    return open + (paths[name] || '') + '</svg>';
  }

  function avatar(person, small) {
    return '<span class="avatar' + (small ? ' avatar--sm' : '') + '">' + esc(person.initials) + '</span>';
  }

  function toneClass(prefix, tone) { return prefix + '--' + (tone || 'muted'); }

  function callRow(label, number, extraBtn) {
    return '' +
      '<div class="spread">' +
        '<div class="grow">' +
          '<div class="small muted">' + esc(label) + '</div>' +
          '<div class="phone">' + esc(number) + '</div>' +
        '</div>' +
        '<a class="btn btn--primary" href="' + telHref(number) + '">Call</a>' +
        (extraBtn || '') +
      '</div>';
  }

  /* ---- the standing evacuation facts, shown on several screens ---------- */

  function residentRouteCard() {
    var b = C().building || {};
    var room = myRoom();
    var stair = nearestExitStair(room);
    var feet = stair ? exitDistances(room)[stair.letter] : null;

    if (!stair) {
      return '' +
        '<section class="route">' +
          '<p class="label">Your route</p>' +
          '<div class="route__head">Tell the app your room</div>' +
          '<p class="small muted" style="margin:5px 0 0">Then it can name your nearest stair and ' +
            'how far it is, instead of a general instruction.</p>' +
          '<div class="cluster" style="margin-top:11px">' +
            '<button class="btn btn--primary" type="button" data-action="open-sheet" data-sheet="setup">' +
              'Set my room</button>' +
          '</div>' +
        '</section>';
    }

    return '' +
      '<section class="route">' +
        '<p class="label">Your route from ' + esc(room) + '</p>' +
        '<div class="route__head">Stair ' + esc(stair.letter) +
          (feet ? ' &mdash; ' + feet + ' ft' : '') + '</div>' +
        '<p class="small muted" style="margin:5px 0 0">' +
          esc(directionTo(stair, room)) + '. Lets out into the ' + esc(stair.exitsTo) +
          '. Then go to ' + esc(b.musterPoint) + '.' +
        '</p>' +
        '<div class="warnbox">' + icon('warn', 17) + '<span>Do not use the elevators</span></div>' +
      '</section>';
  }

  function refugeCard() {
    var cfg = C();
    var refuge = null;
    (cfg.stairs || []).forEach(function (s) { if (s.kind === 'refuge') refuge = s; });
    if (!refuge) return '';
    return '' +
      '<section class="infobox">' +
        '<p class="label">If you cannot use the stairs</p>' +
        '<p>Go to the area of refuge in Stair ' + esc(refuge.letter) + ' (' +
          esc(refuge.refuge || '') + ') and call ' + esc((cfg.contacts || {}).emergency) +
          ' or the duty phone. Say your floor, your room and that you are in the refuge area.</p>' +
      '</section>';
  }

  /* ------------------------------------------------------------- the plan */

  /* ---- the kit on the wall ---------------------------------------------
     Drawn as a chip in the corner of whatever cell it hangs on. Filled
     stroke glyphs rather than text, because at this size a word would be
     unreadable and a bare colour would mean nothing without the key. */

  function fixtures() { return C().fixtures || []; }

  function fixtureGlyph(kind, size) {
    var s = size || 13;
    var paths = {
      extinguisher: '<rect x="7" y="6.6" width="6" height="9.8" rx="1.7"/>' +
        '<path d="M8.6 6.6V5.4a1.4 1.4 0 0 1 2.8 0v1.2M13 7.4l2-1.3M13.2 4.8l1.8 1.1"/>',
      aed: '<path d="M10 16.4 4.4 10.9a3.6 3.6 0 1 1 5.1-5.1l.5.5.5-.5a3.6 3.6 0 1 1 5.1 5.1L10 16.4Z"/>' +
        '<path d="M10.7 7.6 8.8 10.6h2.3l-.5 2.4 2.1-3h-2.3l.3-2.4Z"/>'
    };
    if (!paths[kind]) return '';
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 20 20" fill="none" ' +
      'stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" ' +
      'aria-hidden="true">' + paths[kind] + '</svg>';
  }

  /* Which fixtures sit on this one cell. `where` describes a cell:
     { stair: 'B' }, or { floorId: '3', space: 'Main lobby' | room: '317' }. */
  function fixturesOn(where) {
    return fixtures().filter(function (f) {
      if (where.stair) {
        if (f.atStairs === true) return true;
        return Array.isArray(f.atStairs) && f.atStairs.indexOf(where.stair) >= 0;
      }
      return (f.at || []).some(function (a) {
        if (a.floorId !== where.floorId) return false;
        if (where.space !== undefined) return a.space === where.space;
        if (where.room !== undefined) return String(a.room) === String(where.room);
        return false;
      });
    });
  }

  function fixtureChips(where) {
    return fixturesOn(where).map(function (f) {
      return '<span class="fixture fixture--' + esc(f.kind) + '" title="' + esc(f.label) + '">' +
        fixtureGlyph(f.kind) + '</span>';
    }).join('');
  }

  function planRoomCell(number, opts) {
    var isYou = opts.youNumber && number === opts.youNumber;
    var isSel = opts.selected && opts.selected.kind === 'room' && opts.selected.id === number;
    var cls = 'plan__cell' + (isYou ? ' plan__cell--you' : '') + (isSel && !isYou ? ' plan__cell--sel' : '');
    var inner = '<span>' + esc(number) + '</span>' + (isYou ? '<span class="plan__you">YOU</span>' : '') +
      fixtureChips({ floorId: opts.floorId, room: number });
    if (!opts.interactive) return '<div class="' + cls + '">' + inner + '</div>';
    return '<button class="' + cls + '" type="button" data-action="plan-room" data-room="' +
      esc(number) + '" aria-label="Room ' + esc(number) + (isYou ? ', your room' : '') + '">' +
      inner + '</button>';
  }

  function planStairCell(stair, opts) {
    var isExit = stair.kind === 'exit';
    var isRoute = opts.routeStair === stair.letter;
    var isSel = opts.selected && opts.selected.kind === 'stair' && opts.selected.id === stair.letter;
    var cls = 'plan__stair ' + (isExit ? 'plan__stair--exit' : 'plan__stair--refuge') +
      (isRoute ? ' plan__stair--nearest' : '') + (isSel ? ' plan__stair--sel' : '');
    var inner = '<b>' + esc(stair.letter) + '</b><small>' + (isExit ? 'EXIT' : 'REFUGE') + '</small>' +
      fixtureChips({ stair: stair.letter });
    if (!opts.interactive) return '<div class="' + cls + '">' + inner + '</div>';
    return '<button class="' + cls + '" type="button" data-action="plan-stair" data-stair="' +
      esc(stair.letter) + '" aria-label="Stair ' + esc(stair.letter) +
      (isExit ? ', exit' : ', area of refuge') + '">' + inner + '</button>';
  }

  /* A corridor segment lights up when it lies between your room and the
     stair you have selected — this is the route, drawn. */
  function segmentOnRoute(lo, hi, roomPos, stairPos) {
    if (roomPos === null || stairPos === null) return false;
    var a = Math.min(roomPos, stairPos), b = Math.max(roomPos, stairPos);
    return a < hi && b > lo;
  }

  function renderPlan(floor, opts) {
    opts = opts || {};
    var cfg = C();
    var stairs = cfg.stairs || [];
    var pos = (cfg.geometry || {}).stairPositions || {};
    var room = myRoom();
    var info = roomInfo(room);
    var onMyFloor = info && info.floorId === floor.id;

    var o = {
      interactive: opts.interactive !== false,
      selected: opts.selected || null,
      routeStair: opts.routeStair || null,
      youNumber: onMyFloor ? info.number : null,
      floorId: floor.id
    };

    var roomPos = onMyFloor ? info.index : null;
    var routeStairObj = o.routeStair ? stairByLetter(o.routeStair) : null;
    var stairPos = routeStairObj && pos[routeStairObj.side] !== undefined ? pos[routeStairObj.side] : null;

    function side(name) { return stairs.filter(function (s) { return s.side === name; }); }

    function roomRow(sideName) {
      var r = (floor.roomRange || {})[sideName];
      if (!r) return '';
      var cells = '';
      for (var n = r[0]; n <= r[1]; n++) cells += planRoomCell(floor.id + String(n), o);
      return '<div class="plan__row">' + cells + '</div>';
    }

    var html = '<div class="plan">';

    if (floor.roomRange) {
      html += roomRow('north');
    } else if (floor.spaces) {
      html += '<div class="plan__row">' + floor.spaces.map(function (sp) {
        return '<div class="plan__cell plan__cell--space">' + esc(sp) +
          fixtureChips({ floorId: floor.id, space: sp }) + '</div>';
      }).join('') + '</div>';
    }

    var west = side('west'), center = side('center'), east = side('east');
    var westPos = west.length && pos.west !== undefined ? pos.west : -1;
    var centerPos = center.length && pos.center !== undefined ? pos.center : 2.5;
    var eastPos = east.length && pos.east !== undefined ? pos.east : 6;

    var segA = segmentOnRoute(westPos, centerPos, roomPos, stairPos);
    var segB = segmentOnRoute(centerPos, eastPos, roomPos, stairPos);

    html += '<div class="plan__row">';
    west.forEach(function (s) { html += planStairCell(s, o); });
    html += '<div class="plan__corridor' + (segA ? ' plan__corridor--route' : '') + '">' +
      (segA ? 'your route' : 'corridor') + '</div>';
    center.forEach(function (s) { html += planStairCell(s, o); });
    html += '<div class="plan__corridor' + (segB ? ' plan__corridor--route' : '') + '">' +
      (segB ? 'your route' : 'corridor') + '</div>';
    east.forEach(function (s) { html += planStairCell(s, o); });
    html += '</div>';

    if (floor.roomRange) html += roomRow('south');

    html += '</div>';

    if (opts.legend !== false) {
      html += '' +
        '<div class="legend">' +
          '<span><i class="is-exit"></i>Exit stair</span>' +
          '<span><i></i>Area of refuge</span>' +
          (onMyFloor ? '<span><i class="is-you"></i>Your room</span>' : '') +
        '</div>';

      /* Every fixture is listed whether or not this floor has one, with the
         sentence that says where it is. On floor 3 that line is the whole
         point: the symbol is not here, and here is where it is. */
      if (fixtures().length) {
        html += '<ul class="fixkey">' + fixtures().map(function (f) {
          return '<li><span class="fixture fixture--' + esc(f.kind) + '">' +
            fixtureGlyph(f.kind) + '</span><span><b>' + esc(f.label) + '</b>' +
            (f.where ? ' &middot; ' + esc(f.where) : '') + '</span></li>';
        }).join('') + '</ul>';
      }
    }

    return html;
  }

  /* ------------------------------------------------------------- the views */

  /* ---- today, from the RAs ---------------------------------------------
     This replaced a tile that could only say "2:00 PM today". A banner has
     room for what is actually on, who is running it, and whether it is your
     wing or the whole hall — which is the part that decides whether you go.
     An RA's own note on an event is carried through verbatim. */

  function eventsToday() {
    return allEvents()
      .filter(function (ev) { return sameDay(eventDate(ev), today()); })
      .sort(function (a, b) { return minutesOfDay(a.time) - minutesOfDay(b.time); });
  }

  function todayBanner() {
    var list = eventsToday();

    var head = '' +
      '<div class="today__head">' +
        '<span class="today__icon">' + icon('calendar', 15) + '</span>' +
        '<h2 class="today__title">Today\u2019s events</h2>' +
        '<a class="today__all" href="#events">All events' + icon('chevron', 13) + '</a>' +
      '</div>';

    if (!list.length) {
      var next = upcomingEvents(1)[0];
      return '<section class="today today--empty">' + head +
        '<p class="today__none">Nothing on in the building today.' +
        (next ? ' Next is <b>' + esc(next.title) + '</b>, ' +
          esc(fmtDayShort(eventDate(next))) + ' at ' + esc(next.time) + '.' : '') +
        '</p></section>';
    }

    return '<section class="today">' + head + '<ul class="today__list">' +
      list.map(function (ev) {
        var host = staffById(ev.hostId);
        return '<li><a class="today__row" href="#events">' +
          '<span class="today__time">' + esc(ev.time) + '</span>' +
          '<span class="today__body">' +
            '<span class="today__name">' + esc(ev.title) +
              (Store.isGoing(ev.id) ? '<span class="pill pill--good">Going</span>' : '') + '</span>' +
            '<span class="today__meta">' + esc(ev.where) +
              (host ? ' &middot; ' + esc(firstName(host.name)) : '') +
              (ev.scope ? ' &middot; ' + esc(ev.scope) : '') + '</span>' +
            (ev.note ? '<span class="today__note">' + esc(ev.note) + '</span>' : '') +
          '</span>' +
          icon('chevron', 15) +
        '</a></li>';
      }).join('') + '</ul></section>';
  }

  function viewHome() {
    var s = Store.get(), cfg = C(), b = cfg.building || {}, con = cfg.contacts || {};
    var duty = dutyStaffFor(today());
    var st = statusState(s.status.state);
    var room = myRoom();
    var stair = nearestExitStair(room);
    var feet = stair ? exitDistances(room)[stair.letter] : null;
    var html = '';

    /* ---- the hero: the one thing that matters right now ---- */
    if (s.alert && s.checkIn) {
      html += '' +
        '<section class="hero hero--alert">' +
          '<div class="hero__meta">' + icon('check', 15) + 'Checked in</div>' +
          '<h2 class="hero__title">You are safe at the muster point</h2>' +
          '<p class="hero__sub">Checked in at ' + esc(fmtClock(s.checkIn.at)) +
            '. Stay here until the all-clear is posted.</p>' +
          '<div class="hero__actions">' +
            '<a class="btn btn--primary" href="#alert">See updates</a>' +
          '</div>' +
        '</section>';
    } else if (s.alert) {
      html += '' +
        '<section class="hero hero--alert">' +
          '<div class="hero__meta">' + icon('warn', 15) +
            (s.alert.severity === 'drill' ? 'Drill' : 'Active now') +
            ' &middot; ' + esc(elapsed(s.alert.at)) + '</div>' +
          '<h2 class="hero__title">' + esc(s.alert.headline) + '</h2>' +
          '<p class="hero__sub">' + esc(s.alert.instruction || '') + '</p>' +
          '<div class="hero__actions">' +
            (s.alert.evacuate
              ? '<button class="btn btn--danger bigbtn" type="button" data-action="open-sheet" ' +
                'data-sheet="evacuate">Walk me out</button>'
              : '') +
            '<a class="btn" href="#alert">Details</a>' +
          '</div>' +
        '</section>';
    } else {
      html += '' +
        '<section class="hero">' +
          '<div class="hero__meta">' +
            '<span class="dot" style="color:var(--' + (st.tone === 'good' ? 'good' : 'warn') + ')"></span>' +
            'RA on duty' +
            (inQuietHours() ? ' &middot; quiet hours' : '') +
          '</div>' +
          '<h2 class="hero__title">' + esc(firstName(duty.name)) + ' is ' +
            esc(st.label.toLowerCase()) + '</h2>' +
          '<p class="hero__sub">' +
            (s.status.note ? esc(s.status.note) + ' &middot; ' : '') +
            'updated ' + esc(relTime(s.status.at)) + '</p>' +
          '<div class="hero__actions">' +
            '<a class="btn btn--primary" href="' + telHref(con.dutyPhone) + '">' +
              'Call ' + esc(con.dutyPhone) + '</a>' +
          '</div>' +
        '</section>';
    }

    html += todayBanner();

    /* ---- what do you need? ---- */
    html += '<h2 class="h2" style="margin:4px 0 0">What do you need?</h2>';
    html += '<div class="intents">';

    html += intentTile('help', 'crit', 'Get help',
      'Not sure who to call?', { action: 'open-sheet', sheet: 'help' });

    html += intentTile('fire', 'warn', s.alert && s.alert.evacuate ? 'Walk me out' : 'If the alarm goes',
      (cfg.evacuation.steps.length) + ' steps from your door', { action: 'open-sheet', sheet: 'evacuate' });

    html += intentTile('seat', 'good', 'Find a seat',
      quietCount() ? quietCount() + ' quiet right now' : 'See what is open', { action: 'open-sheet', sheet: 'findseat' });

    html += intentTile('report', 'accent', 'Report a space',
      'Anyone can, anonymous', { action: 'open-sheet', sheet: 'report' });

    if (bookableSpaces().length) {
      html += intentTile('book', 'accent', 'Book a room',
        bookableSpaces().length + ' through Outlook', { href: '#rooms' });
    }

    html += intentTile('exit', 'accent', 'My exit',
      stair ? 'Stair ' + stair.letter + ' · ' + feet + ' ft' : 'Set your room', { href: '#exits' });

    html += '</div>';

    var lower = '', aside = '';

    /* ---- first-run guidance ---- */
    if (!s.tourSeen) {
      aside += '<section class="tourcard">' +
        '<p class="label">New here? This is what it does</p>' +
        '<ol class="tourlist">' +
          (cfg.tour || []).map(function (t, i) {
            return '<li><b>' + (i + 1) + '</b><div><h4>' + esc(t.title) + '</h4>' +
              '<p>' + esc(t.body) + '</p></div></li>';
          }).join('') +
        '</ol>' +
        '<div class="cluster" style="margin-top:13px">' +
          '<button class="btn" type="button" data-action="dismiss-tour">Got it</button>' +
          (profile().onboarded ? '' :
            '<button class="btn btn--primary" type="button" data-action="open-sheet" data-sheet="setup">' +
              'Set my room</button>') +
        '</div>' +
      '</section>';
    }

    /* ---- tonight, compactly ---- */
    /* The banner above already has today, so this row is for the next thing
       after today and stays quiet when there is nothing left to add. */
    var next = upcomingEvents(2).filter(function (ev) {
      return !sameDay(eventDate(ev), today());
    })[0];
    lower += '<section><h2 class="h2">Tonight</h2><div class="card card--flush">';
    lower += '' +
      '<a class="row row--link" href="#oncall">' + avatar(duty) +
        '<span class="grow">' +
          '<span class="row__title">' + esc(duty.name) + ' is on until ' +
            esc((cfg.shift || {}).end) + '</span>' +
          '<span class="row__sub">' + esc(duty.wing) + ' &middot; see the next five nights</span>' +
        '</span>' + icon('chevron', 16) +
      '</a>';
    if (next) {
      var nd = eventDate(next);
      lower += '' +
        '<a class="row row--link" href="#events">' +
          '<span class="none mono small muted" style="width:42px;text-align:center">' +
            esc(MON_SHORT[nd.getMonth()].toUpperCase()) + '<br>' +
            '<span style="font-size:16px">' + nd.getDate() + '</span></span>' +
          '<span class="grow">' +
            '<span class="row__title">' + esc(next.title) + '</span>' +
            '<span class="row__sub">' + esc(next.time) + ' &middot; ' + esc(next.where) + '</span>' +
          '</span>' + icon('chevron', 16) +
        '</a>';
    }
    lower += '</div></section>';

    if (isRa()) {
      lower += '' +
        '<button class="btn btn--block" type="button" data-action="open-sheet" data-sheet="raconsole" ' +
          'style="min-height:50px">' +
          '<span class="ratag">RA</span> Duty controls' +
        '</button>';
    }

    /* The things worth knowing before you need them. */
    aside += '' +
      '<section class="card">' +
        '<p class="label">Worth knowing now</p>' +
        '<dl class="facts">' +
          '<div><dt>Muster point</dt><dd>' + esc(b.musterPoint) + '</dd></div>' +
          '<div><dt>Quiet hours</dt><dd>' + esc(b.quietHours) + '</dd></div>' +
          '<div><dt>AED</dt><dd>' + esc(b.aed) + '</dd></div>' +
          '<div><dt>Duty phone</dt><dd class="mono">' + esc(con.dutyPhone) + '</dd></div>' +
        '</dl>' +
      '</section>';

    html += split(lower, aside);

    return {
      title: b.name,
      sub: room ? 'Room ' + esc(room) + (roomInfo(room) ? ' &middot; ' + esc(roomInfo(room).floor.wing || '') : '')
        : 'Tap Settings to set your room',
      html: html
    };
  }

  /* Two columns on a computer, one on a phone. The main column comes first in
     the markup, so narrow screens get the important half at the top without a
     second layout to maintain. */
  /* Two columns, main first. `cls` takes 'split--index' on a screen where
     the left column is a list you pick from and the right is the thing you
     came to read: there the widths want to be the other way round. */
  function split(main, side, cls) {
    return '<div class="split' + (cls ? ' ' + cls : '') + '">' +
      '<div class="split__col">' + main + '</div>' +
      '<div class="split__col">' + side + '</div>' +
      '</div>';
  }

  function intentTile(iconName, tone, label, meta, target) {
    var attrs = target.href
      ? '<a class="intent intent--' + tone + '" href="' + target.href + '">'
      : '<button class="intent intent--' + tone + '" type="button" data-action="' + target.action +
        '" data-sheet="' + target.sheet + '">';
    var close = target.href ? '</a>' : '</button>';
    return attrs +
      '<span class="intent__icon">' + icon(iconName, 19) + '</span>' +
      '<span class="intent__label">' + esc(label) + '</span>' +
      '<span class="intent__meta">' + esc(meta) + '</span>' +
      close;
  }

  /* ---- alert ----------------------------------------------------------- */

  function viewAlert() {
    var s = Store.get(), cfg = C(), b = cfg.building || {}, con = cfg.contacts || {};
    var duty = dutyStaffFor(today());
    var html = '';

    if (s.alert) {
      var a = s.alert;
      var isDrill = a.severity === 'drill';
      html += '' +
        '<section class="band">' +
          '<div class="band__meta">' +
            '<span class="band__tag' + (isDrill ? ' band__tag--drill' : '') + '">' +
              (isDrill ? 'Drill' : 'Active') + '</span>' +
            '<span class="band__clock">' + esc(fmtClock(a.at)) + ' &middot; ' + esc(elapsed(a.at)) + '</span>' +
          '</div>' +
          '<h2 class="band__title">' + esc(a.headline) + '</h2>' +
          '<p class="band__sub">' +
            (a.location ? esc(a.location) + ' &middot; ' : '') +
            (isDrill ? 'Scheduled drill' : 'Unplanned activation, not a drill') +
          '</p>' +
        '</section>';

      if (a.evacuate) {
        html += s.checkIn
          ? '<div class="checkedin"><b>You are checked in</b>' +
              '<span>At ' + esc(fmtClock(s.checkIn.at)) + '. Stay at the muster point.</span></div>'
          : '<button class="btn btn--danger btn--block bigbtn" type="button" ' +
              'data-action="open-sheet" data-sheet="evacuate">Walk me out, step by step</button>';
      }

      if (a.detail) {
        html += '<section class="card"><p class="label">From the RA on duty</p>' +
          '<p style="margin:0;font-size:13px">' + esc(a.detail) + '</p></section>';
      }

      if (a.evacuate) {
        html += residentRouteCard();
        html += '' +
          '<section class="card">' +
            '<p class="label">Where to go</p>' +
            '<div class="strongtext" style="font-size:14px">' + esc(b.musterPoint) + '</div>' +
            '<p class="small muted" style="margin:4px 0 0">' + esc(b.musterNote || '') +
              ' Check in with ' + esc(duty.name) + ' so the floor sweep can be closed out.</p>' +
          '</section>';
        html += refugeCard();
      } else {
        html += '' +
          '<section class="route">' +
            '<p class="label">What to do</p>' +
            '<div class="route__head">' + esc(a.instruction || 'Follow staff instructions.') + '</div>' +
          '</section>';
      }

      html += '<section class="card"><p class="label">Updates</p><ol class="timeline">';
      (a.updates || []).slice().reverse().forEach(function (u) {
        html += '<li><span class="timeline__time">' + esc(fmtClock(u.at)) + '</span>' +
          '<span class="timeline__text">' + esc(u.text) +
          (u.by ? ' <span class="muted">' + esc(u.by) + '</span>' : '') + '</span></li>';
      });
      html += '<li class="pending"><span class="timeline__time">Pending</span>' +
        '<span class="timeline__text">All-clear comes from ' + esc(con.policeName) +
        '. Do not re-enter until it is posted here.</span></li>';
      html += '</ol></section>';

      html += '<section class="card">' +
        callRow('Duty phone · ' + duty.name, con.dutyPhone,
          '<a class="btn btn--danger" href="' + telHref(con.emergency) + '">' + esc(con.emergency) + '</a>') +
        '</section>';

    } else {
      html += '' +
        '<section class="card">' +
          '<div class="statusbox statusbox--good">' +
            '<span class="dot"></span>' +
            '<span class="statusbox__text">No active alerts</span>' +
          '</div>' +
          '<p class="footnote">' +
            (s.lastAllClear
              ? 'All-clear posted ' + esc(relTime(s.lastAllClear.at)) + '.'
              : 'The fire panel is normal.') +
            (lastDrillText() ? ' Last drill ' + esc(lastDrillText()) + '.' : '') +
          '</p>' +
        '</section>';

      var aLeft = '', aRight = '';
      aLeft += '<button class="btn btn--block bigbtn" type="button" data-action="open-sheet" ' +
        'data-sheet="evacuate">Practise the walk-out</button>';
      aLeft += '<h2 class="h2" style="margin-bottom:0">If an alarm sounds</h2>';
      aLeft += residentRouteCard();
      aRight += '' +
        '<section class="card">' +
          '<p class="label">Muster point</p>' +
          '<div class="strongtext" style="font-size:14px">' + esc(b.musterPoint) + '</div>' +
          '<p class="small muted" style="margin:4px 0 0">' + esc(b.musterNote || '') + '</p>' +
        '</section>';
      aRight += refugeCard();
      aRight += '' +
        '<section class="card card--quiet">' +
          '<p class="label">Who can post an alert here</p>' +
          '<p class="small" style="margin:0">Only RA staff, and only from a template, so the exit ' +
            'route and muster point are always attached. Residents cannot post one, by design: ' +
            'an alert nobody can trust is worse than none.</p>' +
        '</section>';
      html += split(aLeft, aRight);
    }

    if (isRa()) {
      html += '<button class="btn btn--block" type="button" data-action="open-sheet" ' +
        'data-sheet="raconsole" style="min-height:50px"><span class="ratag">RA</span> Duty controls</button>';
    }

    return {
      title: s.alert ? 'Alert' : 'Alerts',
      sub: esc(b.name) + ' &middot; ' + esc(b.firePanelZone || ''),
      html: html
    };
  }

  /* ---- on call --------------------------------------------------------- */

  function viewOnCall() {
    var s = Store.get(), cfg = C(), con = cfg.contacts || {};
    var t = today();
    var duty = dutyStaffFor(t);
    var st = statusState(s.status.state);
    var html = '', left = '', right = '';

    left += '' +
      '<section class="card">' +
        '<div class="spread" style="margin-bottom:11px">' +
          '<p class="label grow" style="margin:0">Tonight</p>' +
          '<span class="pill ' + toneClass('pill', st.tone) + '">' + esc(st.label) + '</span>' +
        '</div>' +
        '<div class="spread">' + avatar(duty) +
          '<div class="grow">' +
            '<div class="name">' + esc(duty.name) + '</div>' +
            '<div class="small muted" style="margin-top:1px">' + esc(duty.wing) + ' &middot; ' +
              esc((cfg.shift || {}).start) + ' to ' + esc((cfg.shift || {}).end) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="divider"></div>' +
        callRow('Duty phone', con.dutyPhone,
          '<a class="btn" href="sms:' + digits(con.dutyPhone) + '">Text</a>') +
        '<p class="footnote">' + esc(con.dutyPhoneNote || '') + '.</p>' +
      '</section>';

    left += '<button class="btn btn--block" type="button" data-action="open-sheet" data-sheet="help">' +
      icon('help', 18) + 'Not sure if this is a duty-phone problem?</button>';

    right += '<section><h2 class="h2">Next five nights</h2><div class="card card--flush">';
    for (var i = 0; i < 5; i++) {
      var d = addDays(t, i);
      var who = dutyStaffFor(d);
      var isTonight = i === 0;
      right += '' +
        '<div class="row"' + (isTonight ? ' style="background:var(--accent-bg)"' : '') + '>' +
          '<span class="none mono small" style="width:78px' +
            (isTonight ? ';color:var(--accent-ink)' : ';color:var(--fg-2)') + '">' +
            esc(fmtDayShort(d)) + '</span>' +
          '<span class="grow row__title"' + (isTonight ? ' style="font-weight:600"' : '') + '>' +
            esc(who.name) + '</span>' +
          '<span class="none small muted">' + esc(who.wing) + '</span>' +
        '</div>';
    }
    right += '</div>';
    if (con.gradAssistant) {
      right += '<p class="footnote">Graduate assistant on duty: ' + esc(con.gradAssistant.name) +
        ', ' + esc(con.gradAssistant.note) + '.</p>';
    }
    right += '</section>';

    right += '' +
      '<div class="notecard">' + icon('warn', 17) +
        '<span>Life-threatening emergency: call <strong>' + esc(con.emergency) +
        '</strong> first. ' + esc(con.policeName) + ' ' + esc(con.police) + '.</span>' +
      '</div>';

    /* On a phone the bottom bar has no room for a Residents tab, so this is
       the way in to it. On a computer the rail carries it as well. */
    if (isRa()) {
      var follow = Store.openFollowUps().length;
      left += '<div class="cluster">' +
        '<button class="btn grow" type="button" data-action="open-sheet" ' +
          'data-sheet="raconsole" style="min-height:50px">' +
          '<span class="ratag">RA</span> Duty controls</button>' +
        '<a class="btn grow" href="#people" style="min-height:50px">' + icon('people', 18) +
          'Your residents' + (follow ? ' (' + follow + ')' : '') + '</a>' +
        '</div>';
    }

    html = split(left, right);

    return {
      title: 'On call',
      sub: esc((cfg.building || {}).name) + ' &middot; ' + esc(fmtDayShort(t)) +
        ' to ' + esc(fmtDayShort(addDays(t, 4))),
      html: html
    };
  }

  /* ---- exits ----------------------------------------------------------- */

  function viewExits() {
    var cfg = C(), b = cfg.building || {};
    var room = myRoom();
    var info = roomInfo(room);

    if (!ui.exitFloor) ui.exitFloor = info ? info.floorId : (cfg.resident || {}).floorId;
    var floor = floorById(ui.exitFloor);

    var nearest = nearestExitStair(room);
    if (!ui.exitSel && nearest) ui.exitSel = { kind: 'stair', id: nearest.letter };

    var routeStair = ui.exitSel && ui.exitSel.kind === 'stair' ? ui.exitSel.id : null;
    var html = '', left = '', right = '';

    left += '<div class="seg" role="group" aria-label="Choose a floor">' +
      (cfg.floors || []).map(function (f) {
        return '<button class="seg__btn" type="button" data-action="pick-floor" data-floor="' +
          esc(f.id) + '" aria-pressed="' + (f.id === floor.id ? 'true' : 'false') + '">' +
          esc(f.label) + '</button>';
      }).join('') + '</div>';

    left += '' +
      '<section class="card">' +
        '<div class="sectionhead">' +
          '<h2 class="h2">' + esc(floor.name) + (floor.wing ? ' &mdash; ' + esc(floor.wing) : '') + '</h2>' +
          '<span class="mono small faint" style="letter-spacing:.06em">WEST &rarr; EAST</span>' +
        '</div>' +
        renderPlan(floor, { interactive: true, selected: ui.exitSel, routeStair: routeStair }) +
        planDetail(floor) +
      '</section>';

    left += '<p class="footnote">Click any stair to draw the route from your room, or click a room ' +
      'to make it yours.</p>';

    left += residentRouteCard();

    /* exits list, nearest first when you are on your own floor */
    var onMyFloor = info && info.floorId === floor.id;
    var dist = exitDistances(room);
    var stairs = (cfg.stairs || []).slice();
    if (onMyFloor) {
      stairs.sort(function (a, c) {
        var da = dist[a.letter], dc = dist[c.letter];
        if (da == null && dc == null) return 0;
        if (da == null) return 1;
        if (dc == null) return -1;
        return da - dc;
      });
    }

    right += '<section><h2 class="h2">Exits from ' + esc(floor.wing || floor.name) + '</h2>' +
      '<div class="card card--flush">';
    stairs.forEach(function (st) {
      var isExit = st.kind === 'exit';
      var feet = onMyFloor ? dist[st.letter] : null;
      var title = 'Stair ' + esc(st.letter) + ' &mdash; ' +
        (isExit ? 'exit to the ' + esc(st.exitsTo) : 'area of refuge');
      var sub = '';
      if (onMyFloor && nearest && st.letter === nearest.letter) {
        sub = 'Your nearest exit &middot; ' + esc(directionTo(st, room));
      } else if (!isExit) {
        sub = esc(st.refuge || '');
      }
      right += '' +
        '<button class="row" type="button" data-action="plan-stair" data-stair="' + esc(st.letter) + '" ' +
          'style="width:100%;border:0;background:none;text-align:left;cursor:pointer;font:inherit;color:inherit">' +
          '<span class="stairbadge' + (isExit ? ' stairbadge--exit' : '') + '">' + esc(st.letter) + '</span>' +
          '<span class="grow">' +
            '<span class="row__title">' + title + '</span>' +
            (sub ? '<span class="row__sub">' + sub + '</span>' : '') +
          '</span>' +
          (feet ? '<span class="none mono small muted">' + feet + ' ft</span>' : '') +
        '</button>';
    });
    right += '</div></section>';

    right += '<button class="btn btn--block" type="button" data-action="open-sheet" ' +
      'data-sheet="evacuate" style="min-height:48px">' + icon('fire', 18) +
      'Walk me out, step by step</button>';

    right += '' +
      '<section class="card">' +
        '<div class="stack" style="gap:5px">' +
          '<div class="small muted">AED &mdash; ' + esc(b.aed) + '</div>' +
          '<div class="small muted">Extinguishers &mdash; ' + esc(b.extinguishers) + '</div>' +
          '<div class="small muted">Muster point &mdash; ' + esc(b.musterPoint) + '</div>' +
        '</div>' +
      '</section>';

    right += '<p class="footnote">This matches the printed plan posted beside each stairwell, ' +
      'revised ' + esc(b.planRevised) + '. If the two ever disagree, follow the printed plan.</p>';

    html = split(left, right);

    return {
      title: 'Exits',
      sub: esc(b.name) + ' &middot; plan revised ' + esc(b.planRevised),
      html: html
    };
  }

  function planDetail(floor) {
    var sel = ui.exitSel;
    if (!sel) return '';
    var room = myRoom();
    var dist = exitDistances(room);
    var info = roomInfo(room);

    if (sel.kind === 'stair') {
      var st = stairByLetter(sel.id);
      if (!st) return '';
      var onMyFloor = info && info.floorId === floor.id;
      var feet = dist[st.letter];
      return '' +
        '<div class="detailpanel">' +
          '<div class="detailpanel__title">Stair ' + esc(st.letter) +
            (st.kind === 'exit' ? ' &mdash; exit to the ' + esc(st.exitsTo)
                                : ' &mdash; area of refuge') + '</div>' +
          '<div class="detailpanel__sub">' +
            (onMyFloor && feet
              ? esc(directionTo(st, room)) + ', about ' + feet + ' ft from ' + esc(room) + '.'
              : (st.kind === 'exit' ? 'Runs the full height of the building.' : esc(st.refuge || ''))) +
          '</div>' +
          (st.kind === 'exit'
            ? '<div class="cluster"><button class="btn btn--sm" type="button" ' +
              'data-action="open-sheet" data-sheet="evacuate">Walk this route</button></div>'
            : '') +
        '</div>';
    }

    var isMine = digits(room) === sel.id;
    var sDist = exitDistances(sel.id);
    var near = nearestExitStair(sel.id);
    return '' +
      '<div class="detailpanel">' +
        '<div class="detailpanel__title">Room ' + esc(sel.id) + (isMine ? ' &mdash; yours' : '') + '</div>' +
        '<div class="detailpanel__sub">' +
          (near ? 'Nearest exit is Stair ' + esc(near.letter) + ', about ' +
            sDist[near.letter] + ' ft away.' : 'No exit data for this room.') +
        '</div>' +
        (isMine ? '' :
          '<div class="cluster"><button class="btn btn--sm" type="button" data-action="set-room" ' +
            'data-room="' + esc(sel.id) + '">Make this my room</button></div>') +
      '</div>';
  }

  /* ---- study ----------------------------------------------------------- */

  /* The one control that tells you Study and Book are the same place. It
     renders identically at the top of both, so switching never feels like
     leaving. */
  function spacesSeg(current) {
    var tabs = [['study', 'Open now'], ['rooms', 'Reserve']];
    if (!bookableSpaces().length || !bookingCfg().enabled) return '';
    return '<div class="seg" role="group" aria-label="Study spaces or bookable rooms">' +
      tabs.map(function (t) {
        return '<a class="seg__btn" href="#' + t[0] + '" aria-current="' +
          (t[0] === current ? 'page' : 'false') + '">' + esc(t[1]) + '</a>';
      }).join('') + '</div>';
  }

  function viewStudy() {
    var cfg = C(), b = cfg.building || {};
    var states = allSpaceStates();
    var filter = ui.studyFilter;

    var shown = states.filter(function (x) {
      if (filter === 'quiet') return x.level && x.level.id === 'quiet' && !x.space.closed;
      if (filter === 'seats') return !x.space.closed && x.seatsOpen !== null && x.seatsOpen > 0;
      return true;
    });

    var live = Store.liveReports().length;
    var left = '', right = '';

    left += spacesSeg('study');

    left += '<div class="cluster">' +
      '<button class="btn btn--primary grow" type="button" data-action="open-sheet" data-sheet="findseat" ' +
        'style="min-height:50px">' + icon('seat', 18) + 'Find me a seat</button>' +
      '<button class="btn grow" type="button" data-action="open-sheet" data-sheet="report" ' +
        'style="min-height:50px">' + icon('report', 18) + 'Report a space</button>' +
      '</div>';

    left += '<div class="chiprow" role="group" aria-label="Filter spaces">' +
      [['all', 'All ' + states.length], ['quiet', 'Quiet only'], ['seats', 'Seats open']]
        .map(function (f) {
          return '<button class="btn btn--sm" type="button" data-action="study-filter" data-filter="' +
            f[0] + '" aria-pressed="' + (filter === f[0] ? 'true' : 'false') + '">' + esc(f[1]) + '</button>';
        }).join('') + '</div>';

    if (!shown.length) {
      left += '<div class="card"><p class="empty">Nothing matches that filter right now.</p></div>';
    }

    left += '<div class="cards">';
    shown.forEach(function (x) {
      left += spaceCard(x, b);
    });
    left += '</div>';

    left += noiseKey();

    /* This half of the app belongs to the residents, and it says so. The
       noise and seat numbers only work if people add to them, so nothing
       here is behind the staff passcode. */
    right += '' +
      '<section class="card card--open">' +
        '<p class="label">Anyone can update these</p>' +
        '<p class="small" style="margin:0 0 11px">You do not need to be an RA, and you do not ' +
          'sign in. Pick a space, say how loud it is and roughly how many seats are free. It is ' +
          'anonymous, and it is the only way the numbers stay true.</p>' +
        '<button class="btn btn--block" type="button" data-action="open-sheet" data-sheet="report">' +
          'Report where you are now</button>' +
        '<p class="footnote">' + live + ' live ' + (live === 1 ? 'report' : 'reports') +
          ' in the building right now. Each one expires after ' + Store.reportTtlMinutes +
          ' minutes, because a stale report is worse than none.</p>' +
      '</section>';

    right += '' +
      '<section class="card card--quiet">' +
        '<p class="label">Quiet hours</p>' +
        '<p class="small" style="margin:0">' + esc(b.quietHours) + ' across the whole building. ' +
          'The fourth-floor lounge keeps them all day.</p>' +
      '</section>';

    return {
      title: 'Study spaces',
      sub: 'Reported by residents &middot; quiet hours ' + esc(b.quietHours),
      html: split(left, right)
    };
  }

  /* The pills on the cards are the same three words every time, so the key
     does not translate colours into labels, which would tell nobody
     anything. It says what each label means for the walk over there, and it
     is made of the real pills rather than swatches that approximate them. */
  function noiseKey() {
    var cfg = C();
    var rows = (cfg.noiseLevels || []).concat(cfg.noiseExtraStates || []);
    if (rows.length < 2) return '';

    return '' +
      '<div class="dotkey">' +
        '<p class="label">What the labels mean</p>' +
        '<ul class="pillkey">' +
          rows.map(function (r) {
            return '<li><span class="pill ' + toneClass('pill', r.tone) + '">' +
              esc(r.label) + '</span><span>' +
              esc(String(r.means || '').replace('{minutes}', Store.reportTtlMinutes)) +
              '</span></li>';
          }).join('') +
        '</ul>' +
      '</div>';
  }

  function spaceCard(x, b) {
    var pct = x.space.closed || x.seatsOpen === null ? null :
      Math.round(((x.space.seats - x.seatsOpen) / x.space.seats) * 100);
    var tone = x.space.closed ? 'muted' : (x.level ? x.level.tone : 'muted');
    var pillLabel = x.space.closed ? 'Closed' : (x.level ? x.level.label : 'No report');

    return '' +
      '<article class="card' + (x.space.closed ? ' card--quiet' : '') + '" style="padding:12px 14px">' +
        '<div class="spread" style="align-items:flex-start">' +
          '<div class="grow">' +
            '<h3 style="margin:0;font-size:14px;font-weight:600' +
              (x.space.closed ? ';color:var(--fg-2)' : '') + '">' + esc(x.space.name) + '</h3>' +
            '<p class="small muted mono" style="margin:3px 0 0">' +
              esc(seatsText(x)) +
              (x.space.closed && x.space.opensAt ? ' &middot; opens ' + esc(x.space.opensAt) : '') +
              (!x.space.closed && x.latest
                ? ' &middot; ' + x.reports.length + (x.reports.length === 1 ? ' report' : ' reports') +
                  ' &middot; ' + esc(relTime(x.latest.at))
                : '') +
            '</p>' +
            '<p class="small faint" style="margin:3px 0 0">' + esc(x.space.where) +
              (x.space.quietHours ? ' &middot; quiet hours ' + esc(b.quietHours) : '') + '</p>' +
          '</div>' +
          '<span class="pill ' + toneClass('pill', tone) + '">' + esc(pillLabel) + '</span>' +
        '</div>' +
        (pct === null ? '' :
          '<div class="meter"><div class="meter__fill ' +
            toneClass('meter__fill', x.level ? x.level.tone : 'muted') +
            '" style="width:' + pct + '%"></div></div>') +
        '<div class="cluster" style="margin-top:10px">' +
          (x.space.closed ? '' :
            '<button class="btn btn--sm" type="button" data-action="open-sheet" data-sheet="report" ' +
              'data-space="' + esc(x.space.id) + '">I am here now</button>') +
          (x.space.booking
            ? '<button class="btn btn--sm" type="button" data-action="open-sheet" data-sheet="book" ' +
              'data-space="' + esc(x.space.id) + '">Book it</button>'
            : '') +
        '</div>' +
      '</article>';
  }

  /* ---- residents: check-ins and what was said ---------------------------
     RA-only, top to bottom. A resident's own copy of the app has no reason
     to hold what their RA wrote about them, so the route itself asks for the
     passcode rather than hiding a button. --------------------------------- */

  function viewPeople() {
    if (!isRa()) {
      return {
        title: 'Residents',
        sub: 'RA staff only',
        html: '' +
          '<section class="card">' +
            '<div class="lockhead">' + icon('lock', 20) +
              '<div><p class="label" style="margin:0">This screen is for RA staff</p>' +
              '<p class="small muted" style="margin:4px 0 0">It holds the check-in schedule and ' +
                'the notes from those conversations, so it stays behind the staff passcode.</p>' +
              '</div>' +
            '</div>' +
            '<button class="btn btn--primary btn--block" type="button" data-action="open-sheet" ' +
              'data-sheet="staff" style="margin-top:13px">Unlock staff mode</button>' +
          '</section>'
      };
    }

    var cfg = C(), oo = oneOnOneCfg();
    var duty = dutyStaffFor(today());
    var all = residentList();
    var scope = ui.peopleScope || 'mine';
    var list = scope === 'mine'
      ? all.filter(function (r) { return r.raId === duty.id; })
      : all;
    if (!list.length) list = all;

    if (!ui.personSel || !residentById(ui.personSel)) {
      ui.personSel = list.length ? list[0].id : null;
    }

    var left = '', right = '';

    /* What needs doing, before the list of everyone. */
    var soon = Store.upcomingMeetings();
    var flags = Store.openFollowUps();

    left += '' +
      '<div class="cluster">' +
        '<button class="btn btn--primary grow" type="button" data-action="open-sheet" ' +
          'data-sheet="schedule" style="min-height:48px">' + icon('clock', 18) +
          'Schedule a check-in</button>' +
      '</div>';

    if (soon.length || flags.length) {
      left += '<section class="card card--open">';
      if (soon.length) {
        left += '<p class="label">Next up</p><div class="stack">';
        soon.slice(0, 3).forEach(function (m) {
          var who = residentById(m.residentId);
          left += '' +
            '<button class="row row--btn" type="button" data-action="pick-person" ' +
              'data-person="' + esc(m.residentId) + '">' +
              '<span class="none mono small" style="width:96px;color:var(--accent-ink)">' +
                esc(fmtDayShort(new Date(m.at))) + '<br>' + esc(fmtClock(m.at)) + '</span>' +
              '<span class="grow">' +
                '<span class="row__title">' + esc(who ? who.name : 'Resident') + '</span>' +
                '<span class="row__sub">' + esc(purposeLabel(m.purposeId)) +
                  (m.place ? ' &middot; ' + esc(m.place) : '') + '</span>' +
              '</span>' + icon('chevron', 16) +
            '</button>';
        });
        left += '</div>';
      }
      if (flags.length) {
        left += '<p class="label" style="margin-top:' + (soon.length ? '13px' : '0') + '">' +
          flags.length + ' marked for follow-up</p><div class="stack">';
        flags.slice(0, 3).forEach(function (nt) {
          var who = residentById(nt.residentId);
          left += '' +
            '<button class="row row--btn" type="button" data-action="pick-person" ' +
              'data-person="' + esc(nt.residentId) + '">' +
              '<span class="grow">' +
                '<span class="row__title">' + esc(who ? who.name : 'Resident') + '</span>' +
                '<span class="row__sub">' + esc(nt.text.slice(0, 70)) +
                  (nt.text.length > 70 ? '&hellip;' : '') + '</span>' +
              '</span>' + icon('chevron', 16) +
            '</button>';
        });
        left += '</div>';
      }
      left += '</section>';
    }

    left += '' +
      '<div class="sectionhead">' +
        '<h2 class="h2">' + (scope === 'mine' ? 'Your residents' : 'Everyone in the hall') + '</h2>' +
        '<div class="seg" role="group" aria-label="Which residents">' +
          '<button class="seg__btn" type="button" data-action="people-scope" data-scope="mine" ' +
            'aria-pressed="' + (scope === 'mine' ? 'true' : 'false') + '">Mine</button>' +
          '<button class="seg__btn" type="button" data-action="people-scope" data-scope="all" ' +
            'aria-pressed="' + (scope === 'all' ? 'true' : 'false') + '">All</button>' +
        '</div>' +
      '</div>';

    left += '<div class="card card--flush">';
    list.forEach(function (r) {
      var next = Store.nextMeetingFor(r.id);
      var rnotes = Store.notesFor(r.id);
      var flagged = rnotes.filter(function (x) { return x.followUp; }).length;
      var sub = next
        ? 'Check-in ' + fmtDayShort(new Date(next.at)) + ' at ' + fmtClock(next.at)
        : (rnotes.length
          ? 'Last note ' + relTime(rnotes[0].at)
          : 'No check-in booked');
      left += '' +
        '<button class="row row--btn' + (r.id === ui.personSel ? ' row--sel' : '') + '" ' +
          'type="button" data-action="pick-person" data-person="' + esc(r.id) + '" ' +
          'aria-pressed="' + (r.id === ui.personSel ? 'true' : 'false') + '">' +
          '<span class="avatar avatar--sm">' + esc(initialsFor(r.name)) + '</span>' +
          '<span class="grow">' +
            '<span class="row__title">' + esc(r.name) + '</span>' +
            '<span class="row__sub">Room ' + esc(r.room) + ' &middot; ' + esc(sub) + '</span>' +
          '</span>' +
          (flagged ? '<span class="pill pill--warn none">' + flagged + '</span>' : '') +
          (next ? '<span class="dot none" style="color:var(--good)"></span>' : '') +
        '</button>';
    });
    left += '</div>';

    left += '<p class="footnote">' + esc(oo.noteWarning || '') + '</p>';

    /* ---- the selected resident ---- */
    var person = residentById(ui.personSel);
    if (!person) {
      right += '<div class="card"><p class="empty">Nobody selected.</p></div>';
      return {
        title: 'Residents',
        sub: list.length + ' people',
        html: split(left, right, 'split--index')
      };
    }

    var next = Store.nextMeetingFor(person.id);
    var history = Store.meetingsFor(person.id).slice().reverse();
    var personNotes = Store.notesFor(person.id);

    right += '' +
      '<section class="card">' +
        '<div class="spread">' +
          '<span class="avatar">' + esc(initialsFor(person.name)) + '</span>' +
          '<div class="grow">' +
            '<div class="name">' + esc(person.name) + '</div>' +
            '<div class="small muted" style="margin-top:1px">Room ' + esc(person.room) +
              ' &middot; ' + esc((staffById(person.raId) || {}).wing || '') + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="divider"></div>' +
        (next
          ? '<p class="label" style="margin:0">Next check-in</p>' +
            '<div class="resultcard">' +
              '<div class="strongtext">' + esc(fmtDayLong(new Date(next.at))) + ' at ' +
                esc(fmtClock(next.at)) + '</div>' +
              '<p class="small muted" style="margin:4px 0 0">' + esc(purposeLabel(next.purposeId)) +
                ' &middot; ' + esc(next.place) + ' &middot; ' + next.minutes + ' min</p>' +
            '</div>' +
            (function () {
              var pu = purposeById(next.purposeId);
              if (!pu || !pu.prompts) return '';
              return '<p class="label" style="margin:12px 0 0">Things to ask</p>' +
                '<ul class="rulelist">' + pu.prompts.map(function (q) {
                  return '<li>' + esc(q) + '</li>';
                }).join('') + '</ul>';
            })() +
            '<div class="cluster" style="margin-top:12px">' +
              '<button class="btn btn--sm" type="button" data-action="meeting-done" ' +
                'data-meeting="' + esc(next.id) + '">It happened</button>' +
              '<button class="btn btn--sm" type="button" data-action="meeting-missed" ' +
                'data-meeting="' + esc(next.id) + '">They did not come</button>' +
              '<button class="btn btn--sm" type="button" data-action="meeting-delete" ' +
                'data-meeting="' + esc(next.id) + '">Cancel</button>' +
            '</div>'
          : '<p class="small muted" style="margin:0 0 11px">No check-in booked with ' +
              esc(firstName(person.name)) + '.</p>' +
            '<button class="btn btn--primary btn--block" type="button" data-action="open-sheet" ' +
              'data-sheet="schedule" data-person="' + esc(person.id) + '">Schedule one</button>') +
      '</section>';

    right += '' +
      '<section class="card">' +
        '<p class="label">Add a note</p>' +
        '<form id="note-add-form" data-person="' + esc(person.id) + '"' +
          (next ? ' data-meeting="' + esc(next.id) + '"' : '') + '>' +
          '<div class="field">' +
            '<label for="note-text" class="none-label">What was said, and what happens next</label>' +
            '<textarea class="textarea" id="note-text" maxlength="900" ' +
              'placeholder="Agreed to swap the quiet-hours rota with 319. Check back in two weeks."' +
              '></textarea>' +
          '</div>' +
          '<label class="checkrow">' +
            '<input type="checkbox" id="note-followup">' +
            '<span>Mark this for follow-up</span>' +
          '</label>' +
          '<button class="btn btn--primary btn--block" type="submit" style="margin-top:9px">' +
            'Save it with ' + esc(firstName(person.name)) + '</button>' +
        '</form>' +
      '</section>';

    right += '<section><h2 class="h2">Notes</h2>';
    if (!personNotes.length) {
      right += '<div class="card"><p class="empty">Nothing written down yet.</p></div>';
    } else {
      right += '<div class="stack">';
      personNotes.forEach(function (nt) {
        var m = nt.meetingId ? Store.meetingById(nt.meetingId) : null;
        right += '' +
          '<article class="card note' + (nt.followUp ? ' note--flag' : '') + '">' +
            '<div class="spread" style="align-items:flex-start">' +
              '<span class="small muted mono grow">' + esc(fmtDayShort(new Date(nt.at))) +
                ' &middot; ' + esc(fmtClock(nt.at)) +
                (nt.by ? ' &middot; ' + esc(nt.by) : '') +
                (m ? ' &middot; ' + esc(purposeLabel(m.purposeId)) : '') + '</span>' +
              (nt.followUp ? '<span class="pill pill--warn none">Follow up</span>' : '') +
            '</div>' +
            '<p class="note__text">' + esc(nt.text) + '</p>' +
            '<div class="cluster">' +
              '<button class="btn btn--sm" type="button" data-action="note-flag" data-note="' +
                esc(nt.id) + '">' + (nt.followUp ? 'Done with it' : 'Follow up') + '</button>' +
              '<button class="btn btn--sm" type="button" data-action="note-delete" data-note="' +
                esc(nt.id) + '">Delete</button>' +
            '</div>' +
          '</article>';
      });
      right += '</div>';
    }
    right += '</section>';

    var past = history.filter(function (m) { return m.status !== 'scheduled' || m.at < Date.now(); });
    if (past.length) {
      right += '<section><h2 class="h2">Check-in history</h2><div class="card card--flush">';
      past.forEach(function (m) {
        right += '' +
          '<div class="row">' +
            '<span class="none mono small muted" style="width:76px">' +
              esc(fmtDayShort(new Date(m.at))) + '</span>' +
            '<span class="grow">' +
              '<span class="row__title">' + esc(purposeLabel(m.purposeId)) + '</span>' +
              '<span class="row__sub">' + esc(m.place) + ' &middot; ' + esc(m.by || '') + '</span>' +
            '</span>' +
            '<span class="pill none ' + (m.status === 'done' ? 'pill--good'
              : m.status === 'missed' ? 'pill--warn' : 'pill--muted') + '">' +
              (m.status === 'done' ? 'Happened' : m.status === 'missed' ? 'Missed' : 'Booked') +
            '</span>' +
          '</div>';
      });
      right += '</div></section>';
    }

    return {
      title: 'Residents',
      sub: list.length + (scope === 'mine' ? ' on your wing' : ' in the hall') +
        (soon.length ? ' &middot; ' + soon.length + ' check-ins booked' : ''),
      html: split(left, right, 'split--index')
    };
  }

  /* ---- book a room ------------------------------------------------------ */

  function viewRooms() {
    var cfg = C(), bcfg = bookingCfg();
    var rooms = bookableSpaces();
    var pending = Store.bookings();
    var html = '';

    if (!bcfg.enabled || !rooms.length) {
      return {
        title: 'Book a room',
        sub: esc((cfg.building || {}).name),
        html: '<div class="card"><p class="empty">No space in this building takes bookings.</p></div>'
      };
    }

    var left = '';

    left += spacesSeg('rooms');

    left += '<button class="btn btn--primary btn--block bigbtn" type="button" ' +
      'data-action="open-sheet" data-sheet="book">' + icon('book', 18) +
      'Book a room</button>';

    /* Bookings you handed to Outlook. The app cannot know the answer, so it
       asks you, rather than pretending to have checked. */
    if (pending.length) {
      left += '<section><h2 class="h2">You started these</h2><div class="stack">';
      pending.slice().reverse().forEach(function (bg) {
        var sp = spaceById(bg.spaceId);
        var start = new Date(bg.startISO);
        left += '' +
          '<article class="card" style="padding:12px 14px">' +
            '<div class="spread" style="align-items:flex-start">' +
              '<div class="grow">' +
                '<div class="strongtext" style="font-size:13px">' +
                  esc(sp ? sp.name : bg.location) + '</div>' +
                '<p class="small muted mono" style="margin:3px 0 0">' +
                  esc(fmtDayShort(start)) + ' &middot; ' +
                  esc(fmtTimeRange(start, bg.minutes)) + '</p>' +
              '</div>' +
              '<span class="pill ' + (bg.confirmed === true ? 'pill--good'
                : bg.confirmed === false ? 'pill--warn' : 'pill--muted') + '">' +
                (bg.confirmed === true ? 'In your calendar'
                  : bg.confirmed === false ? 'Not saved' : 'Not finished') + '</span>' +
            '</div>' +
            (bg.confirmed === null
              ? '<p class="small muted" style="margin:9px 0 0">Did you save it in Outlook?</p>' +
                '<div class="cluster" style="margin-top:7px">' +
                  '<button class="btn btn--sm" type="button" data-action="book-result" ' +
                    'data-id="' + esc(bg.id) + '" data-ok="1">Yes, it is saved</button>' +
                  '<button class="btn btn--sm" type="button" data-action="book-result" ' +
                    'data-id="' + esc(bg.id) + '" data-ok="0">No, not yet</button>' +
                '</div>'
              : '<div class="cluster" style="margin-top:9px">' +
                  (bg.confirmed === false
                    ? '<button class="btn btn--sm" type="button" data-action="open-sheet" ' +
                      'data-sheet="book" data-space="' + esc(bg.spaceId) + '">Start it again</button>'
                    : '') +
                  '<button class="btn btn--sm" type="button" data-action="book-forget" ' +
                    'data-id="' + esc(bg.id) + '">Clear</button>' +
                '</div>') +
          '</article>';
      });
      left += '</div><p class="footnote">This list is a reminder, not a record. Your Outlook ' +
        'calendar is where the booking lives.</p></section>';
    }

    left += '<section><h2 class="h2">Rooms you can reserve</h2><div class="cards">';
    rooms.forEach(function (sp) {
      var bk = sp.booking;
      var st = spaceState(sp);
      left += '' +
        '<article class="card" style="padding:13px 15px">' +
          '<h3 style="margin:0;font-size:14px;font-weight:600">' + esc(sp.name) + '</h3>' +
          '<p class="small muted" style="margin:3px 0 0">' + esc(sp.where) + ' &middot; ' +
            sp.seats + ' seats</p>' +
          '<dl class="facts">' +
            '<div><dt>Open</dt><dd>' + esc(bk.hours || 'All day') + '</dd></div>' +
            '<div><dt>Longest booking</dt><dd>' +
              (bk.maxMinutes >= 60 ? (bk.maxMinutes / 60) + ' hours' : bk.maxMinutes + ' min') +
              '</dd></div>' +
            '<div><dt>Right now</dt><dd>' +
              (sp.closed ? 'Closed' : (st.level ? esc(st.level.label) : 'No report')) + '</dd></div>' +
          '</dl>' +
          '<div class="cluster" style="margin-top:11px">' +
            '<button class="btn btn--primary btn--sm" type="button" data-action="open-sheet" ' +
              'data-sheet="book" data-space="' + esc(sp.id) + '">Book this room</button>' +
            '<button class="btn btn--sm" type="button" data-action="copy" data-value="' +
              esc(bk.location) + '">Copy the room name</button>' +
          '</div>' +
        '</article>';
    });
    left += '</div></section>';

    /* ---- the right column: how this actually works ---- */
    var right = '';

    right += '' +
      '<section class="card">' +
        '<p class="label">How a booking happens</p>' +
        '<ol class="numsteps">' +
          (bcfg.steps || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') +
        '</ol>' +
        '<p class="footnote">' + esc(bcfg.accountNote || '') + ' ' +
          esc(bcfg.availabilityNote || '') + '</p>' +
      '</section>';

    if (bcfg.availabilityEmbedUrl) {
      right += '' +
        '<section class="card card--flush">' +
          '<div style="padding:13px 15px 0"><p class="label" style="margin:0">What is already booked</p>' +
            '<p class="small muted" style="margin:4px 0 11px">Straight from the published Outlook ' +
              'calendar for these rooms.</p></div>' +
          '<div class="embedframe">' +
            '<iframe src="' + esc(bcfg.availabilityEmbedUrl) + '" title="Room calendar" ' +
              'loading="lazy" referrerpolicy="no-referrer"></iframe>' +
          '</div>' +
        '</section>';
    }

    return {
      title: 'Book a room',
      sub: rooms.length + ' reservable ' + (rooms.length === 1 ? 'space' : 'spaces') +
        ' &middot; through Outlook',
      html: split(left, right)
    };
  }

  /* ---- events ---------------------------------------------------------- */

  function viewEvents() {
    var cfg = C();
    if (!ui.month) ui.month = new Date(today().getFullYear(), today().getMonth(), 1);
    if (!ui.selected) ui.selected = today();

    var month = ui.month;
    var first = new Date(month.getFullYear(), month.getMonth(), 1);
    var daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    var lead = first.getDay();
    var rows = Math.ceil((lead + daysInMonth) / 7);
    var total = rows * 7;

    var dotDays = {};
    allEvents().forEach(function (ev) {
      var d = eventDate(ev);
      if (d.getMonth() === month.getMonth() && d.getFullYear() === month.getFullYear()) {
        dotDays[d.getDate()] = true;
      }
    });

    var html = '';
    var left = '';

    left += '<div class="spread">' +
      '<button class="btn btn--sm" type="button" data-action="month" data-delta="-1" ' +
        'aria-label="Previous month">' + icon('back', 15) + '</button>' +
      '<span class="grow" style="text-align:center;font-weight:600">' + esc(fmtMonth(month)) + '</span>' +
      '<button class="btn btn--sm" type="button" data-action="month" data-delta="1" ' +
        'aria-label="Next month">' + icon('chevron', 15) + '</button>' +
      '</div>';

    left += '<section class="card">';
    left += '<div class="cal__dows">' + ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
      .map(function (d) { return '<span class="cal__dow">' + d + '</span>'; }).join('') + '</div>';
    left += '<div class="cal__grid">';

    for (var i = 0; i < total; i++) {
      var dayNum = i - lead + 1;
      if (dayNum < 1 || dayNum > daysInMonth) {
        var other = new Date(month.getFullYear(), month.getMonth(), dayNum);
        left += '<span class="cal__cell cal__cell--muted">' + other.getDate() + '</span>';
        continue;
      }
      var cellDate = new Date(month.getFullYear(), month.getMonth(), dayNum);
      var isToday = sameDay(cellDate, today());
      var isSel = sameDay(cellDate, ui.selected);
      var cls = 'cal__cell' + (isSel ? ' cal__cell--sel' : (isToday ? ' cal__cell--today' : ''));
      left += '<button class="' + cls + '" type="button" data-action="pick-day" data-date="' +
        isoDate(cellDate) + '" aria-pressed="' + (isSel ? 'true' : 'false') + '">' +
        '<span>' + dayNum + '</span>' +
        '<i class="' + (dotDays[dayNum] ? '' : 'is-hidden') + '"></i></button>';
    }
    left += '</div></section>';

    /* Who may change what: residents RSVP, RA staff post and cancel. */
    if (isRa()) {
      left += '<button class="btn btn--block" type="button" data-action="open-sheet" ' +
        'data-sheet="addevent" style="min-height:48px">' +
        '<span class="ratag">RA</span> Add an event</button>';
    } else {
      left += '<p class="footnote" style="margin:0">Events are posted by the RA staff. You can ' +
        'RSVP to any of them, which helps whoever is hosting plan for numbers.</p>';
    }

    var dayEvents = eventsOn(ui.selected);
    var right = '';
    right += '<section><h2 class="h2">' + esc(fmtDayLong(ui.selected)) +
      (sameDay(ui.selected, today()) ? ' &middot; today' : '') + '</h2>';

    if (!dayEvents.length) {
      right += '<div class="card"><p class="empty">Nothing scheduled this day.</p></div>';
    } else {
      right += '<div class="stack">';
      dayEvents.forEach(function (ev) {
        var host = staffById(ev.hostId);
        var going = Store.isGoing(ev.id);
        var count = (ev.going || 0) + (going ? 1 : 0);
        right += '' +
          '<article class="card event" style="padding:12px 14px">' +
            '<span class="event__time">' + esc(ev.time) + '</span>' +
            '<div class="event__body">' +
              '<div class="spread" style="align-items:flex-start">' +
                '<h3 class="event__title grow">' + esc(ev.title) + '</h3>' +
                '<span class="pill pill--' + (ev.scope === 'Hall-wide' ? 'accent' : 'muted') + '">' +
                  esc(ev.scope) + '</span>' +
              '</div>' +
              '<p class="event__where">' + esc(ev.where) +
                (ev.note ? ' &middot; ' + esc(ev.note) : '') + '</p>' +
              '<div class="event__host">' + avatar(host, true) +
                '<span>' + esc(host.name || 'RA staff') +
                  (host.wing ? ' &middot; ' + esc(host.wing) : '') +
                  (ev.postedBy ? ' &middot; posted by ' + esc(ev.postedBy) : '') + '</span></div>' +
              '<div class="cluster" style="margin-top:10px">' +
                '<button class="rsvp" type="button" data-action="rsvp" data-event="' + esc(ev.id) + '" ' +
                  'aria-pressed="' + (going ? 'true' : 'false') + '">' +
                  (going ? icon('check', 15) + 'Going' : 'I am going') +
                  '<span class="rsvp__count">' + count + '</span>' +
                '</button>' +
                (isRa()
                  ? '<button class="btn btn--sm" type="button" data-action="cancel-event" ' +
                    'data-event="' + esc(ev.id) + '">Cancel this event</button>'
                  : '') +
              '</div>' +
            '</div>' +
          '</article>';
      });
      right += '</div>';
    }
    right += '</section>';

    var next = upcomingEvents(4).filter(function (ev) { return !sameDay(eventDate(ev), ui.selected); });
    if (next.length) {
      right += '<section><h2 class="h2">Coming up</h2><div class="card card--flush">';
      next.slice(0, 3).forEach(function (ev) {
        var d = eventDate(ev);
        right += '' +
          '<button class="row" type="button" data-action="pick-day" data-date="' + isoDate(d) + '" ' +
            'style="width:100%;border:0;background:none;text-align:left;cursor:pointer;font:inherit;color:inherit">' +
            '<span class="none mono small muted" style="width:54px">' +
              esc(DOW_SHORT[d.getDay()] + ' ' + d.getDate()) + '</span>' +
            '<span class="grow">' +
              '<span class="row__title">' + esc(ev.title) + '</span>' +
              '<span class="row__sub">' + esc(ev.time) + ' &middot; ' + esc(ev.where) + '</span>' +
            '</span>' + icon('chevron', 16) +
          '</button>';
      });
      right += '</div></section>';
    }

    var cancelledCount = allEvents().length;
    html = split(left, right);

    return {
      title: fmtMonth(month),
      sub: esc((C().building || {}).name) + ' &middot; ' + cancelledCount + ' RA events' +
        (isRa() ? ' &middot; you can post' : ''),
      html: html
    };
  }

  /* ---- settings -------------------------------------------------------- */

  function viewSettings() {
    var s = Store.get(), cfg = C();
    var theme = currentTheme();
    var room = myRoom();
    var html = '<div class="cards">';

    html += '' +
      '<section class="card">' +
        '<p class="label">Your room</p>' +
        '<div class="spread">' +
          '<div class="grow">' +
            '<div class="name">' + (room ? esc(room) : 'Not set') + '</div>' +
            '<div class="small muted" style="margin-top:2px">' +
              (room && nearestExitStair(room)
                ? 'Nearest exit Stair ' + esc(nearestExitStair(room).letter) + ', ' +
                  exitDistances(room)[nearestExitStair(room).letter] + ' ft'
                : 'Set it so the app can show your exit') + '</div>' +
          '</div>' +
          '<button class="btn" type="button" data-action="open-sheet" data-sheet="setup">Change</button>' +
        '</div>' +
      '</section>';

    var access = cfg.staffAccess || {};
    html += '' +
      '<section class="card">' +
        '<div class="spread" style="align-items:flex-start">' +
          '<span class="switchrow__text grow">' +
            '<span class="switchrow__title">' +
              (isRa() ? '<span class="ratag">RA</span> Staff mode is on' : 'Staff mode') + '</span>' +
            '<span class="switchrow__sub">' +
              (isRa()
                ? 'You can set the duty status, post and clear alerts, and add or cancel events. ' +
                  'Turn it off when you hand the duty phone over.'
                : 'Posting alerts and changing events is RA-only and needs the staff passcode. ' +
                  'Everything else, including reporting a study space and RSVPing, is open to ' +
                  'every resident without it.') +
            '</span>' +
          '</span>' +
          (isRa()
            ? '<button class="btn" type="button" data-action="ra-lock">Turn off</button>'
            : '<button class="btn" type="button" data-action="open-sheet" data-sheet="staff">' +
              'Unlock</button>') +
        '</div>' +
        '<p class="footnote">' + esc(access.roleNote || '') +
          '. The passcode is a stand-in so a resident cannot flip this by accident; it is not ' +
          'security, because this page has no server to check it.</p>' +
      '</section>';

    html += '' +
      '<section class="card">' +
        '<p class="label">Appearance</p>' +
        '<div class="seg" role="group" aria-label="Theme">' +
          [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(function (t) {
            return '<button class="seg__btn" type="button" data-action="set-theme" data-theme="' +
              t[0] + '" aria-pressed="' + (theme === t[0] ? 'true' : 'false') + '" ' +
              'style="font-family:var(--font-body);font-size:12px">' + t[1] + '</button>';
          }).join('') +
        '</div>' +
      '</section>';

    html += '' +
      '<section class="card">' +
        '<p class="label">This is a prototype</p>' +
        '<p class="small muted" style="margin:0 0 10px">' +
          'Everything here is placeholder content for a fictional building, and all state lives in ' +
          'this one browser &mdash; another phone will not see reports made here. Edit ' +
          '<span class="mono">data.js</span> to point it at a real building.</p>' +
        '<div class="cluster">' +
          '<button class="btn" type="button" data-action="show-tour">Show the intro again</button>' +
          '<button class="btn" type="button" data-action="reset">Reset the demo</button>' +
        '</div>' +
        (Store.storageWorks() ? '' :
          '<p class="footnote">This browser is blocking storage, so changes will not survive a reload.</p>') +
      '</section>';

    html += '' +
      '<section class="card">' +
        '<p class="label">Install it</p>' +
        '<p class="small muted" style="margin:0">On iPhone, tap Share then &ldquo;Add to Home ' +
          'Screen&rdquo;. On Android, tap the menu then &ldquo;Install app&rdquo;. On a computer, ' +
          'look for the install icon in the address bar. It then opens in its own window and the ' +
          'exit information works without a signal.</p>' +
      '</section>';

    html += '' +
      '<section class="card">' +
        '<p class="label">On a computer</p>' +
        '<p class="small muted" style="margin:0 0 10px">The app lays itself out in two columns ' +
          'on a wide screen and takes keyboard shortcuts.</p>' +
        '<button class="btn" type="button" data-action="open-sheet" data-sheet="keys">' +
          'See the shortcuts</button>' +
      '</section>';

    html += '</div>';

    return { title: 'Settings', sub: esc((cfg.building || {}).name), html: html };
  }

  /* ========================================================== the flows ==
     Each returns { title, body } and reads its step from ui.sheet.step.
     ===================================================================== */

  function sheetSetup() {
    var step = ui.sheet.step || 0;
    var draft = ui.draft || (ui.draft = { floorId: null, room: myRoom() });
    if (!draft.floorId) {
      var info = roomInfo(draft.room);
      draft.floorId = info ? info.floorId : (residentialFloors()[0] || {}).id;
    }

    if (step === 0) {
      var rooms = roomsOnFloor(draft.floorId);
      return {
        title: 'Which room is yours?',
        body: '' +
          '<p class="small muted" style="margin:0">Everything else follows from this: your nearest ' +
            'stair, how far it is, and the walk-out guide.</p>' +
          '<div class="seg" role="group" aria-label="Floor">' +
            residentialFloors().map(function (f) {
              return '<button class="seg__btn" type="button" data-action="setup-floor" data-floor="' +
                esc(f.id) + '" aria-pressed="' + (f.id === draft.floorId ? 'true' : 'false') + '">' +
                esc(f.label) + '</button>';
            }).join('') +
          '</div>' +
          '<div class="roomgrid">' +
            rooms.map(function (r) {
              return '<button type="button" data-action="setup-room" data-room="' + esc(r) + '" ' +
                'aria-pressed="' + (digits(draft.room) === r ? 'true' : 'false') + '">' + esc(r) + '</button>';
            }).join('') +
          '</div>' +
          '<button class="btn btn--block" type="button" data-action="setup-skip">' +
            'I do not live here, skip</button>'
      };
    }

    if (step === 1) {
      return {
        title: 'Are you an RA?',
        body: '' +
          '<p class="small muted" style="margin:0">Residents can do everything except post ' +
            'notices and change events. Staff mode needs the passcode, and you can unlock it ' +
            'later in Settings.</p>' +
          '<div class="optionlist">' +
            '<button class="option" type="button" data-action="setup-role" data-ra="0">' +
              '<span class="option__text">No, I live here' +
                '<span class="option__sub">Report study spaces, RSVP, see alerts</span></span>' +
              icon('chevron', 16) + '</button>' +
            '<button class="option option--accent" type="button" data-action="setup-role" data-ra="1">' +
              '<span class="option__text">Yes, I am on the staff' +
                '<span class="option__sub">Asks for the staff passcode next</span></span>' +
              icon('chevron', 16) + '</button>' +
          '</div>'
      };
    }

    if (step === 3) return staffBody({ thenStep: 2 });

    var room = myRoom();
    var stair = nearestExitStair(room);
    var feet = stair ? exitDistances(room)[stair.letter] : null;
    return {
      title: 'You are set up',
      body: '' +
        (stair
          ? '<div class="resultcard">' +
              '<p class="label">From ' + esc(room) + '</p>' +
              '<div class="route__head">Stair ' + esc(stair.letter) + ' &mdash; ' + feet + ' ft</div>' +
              '<p class="small muted" style="margin:6px 0 0">' + esc(directionTo(stair, room)) +
                '. Out into the ' + esc(stair.exitsTo) + '.</p>' +
            '</div>'
          : '<div class="resultcard"><p style="margin:0;font-size:13px">No room set. The app will ' +
            'show the general evacuation instructions instead of your own route.</p></div>') +
        '<button class="btn btn--primary btn--block bigbtn" type="button" data-action="close-sheet">' +
          'Done</button>'
    };
  }

  function sheetHelp() {
    var step = ui.sheet.step || 0;
    var cfg = C(), con = cfg.contacts || {};

    if (step === 0) {
      /* The dot beside each option is coloured by who answers. Nobody can be
         expected to guess that, so the key goes directly under the list, and
         only names the tones this building's own topics actually use. */
      var toneKey = cfg.helpToneKey || {};
      var tones = [];
      (cfg.helpTopics || []).forEach(function (t) {
        if (toneKey[t.tone] && tones.indexOf(t.tone) < 0) tones.push(t.tone);
      });

      return {
        title: 'What is happening?',
        body: '' +
          '<p class="small muted" style="margin:0">Pick the closest one. It will tell you who to ' +
            'call and what to say.</p>' +
          '<div class="optionlist">' +
            (cfg.helpTopics || []).map(function (t) {
              return '<button class="option option--' + esc(t.tone) + '" type="button" ' +
                'data-action="help-pick" data-topic="' + esc(t.id) + '">' +
                '<span class="option__mark"></span>' +
                '<span class="option__text">' + esc(t.label) + '</span>' +
                icon('chevron', 16) + '</button>';
            }).join('') +
          '</div>' +
          /* One tone in use is not a code, so there is nothing to explain. */
          (tones.length > 1
            ? '<div class="dotkey">' +
                '<ul>' + tones.map(function (tn) {
                  return '<li><span class="dotkey__mark ' + toneClass('dotkey__mark', tn) +
                    '"></span><span>' + esc(toneKey[tn]) + '</span></li>';
                }).join('') + '</ul>' +
              '</div>'
            : '')
      };
    }

    var topic = topicById(ui.sheet.params.topic) || (cfg.helpTopics || [])[0];
    var numbers = {
      emergency: { label: con.emergency, number: con.emergency, name: 'Emergency services' },
      police: { label: con.police, number: con.police, name: con.policeName },
      counseling: { label: con.counseling, number: con.counseling, name: con.counselingName },
      duty: { label: con.dutyPhone, number: con.dutyPhone, name: 'The RA on duty' }
    };
    var target = numbers[topic.contact] || numbers.duty;
    var urgent = topic.tone === 'crit';

    return {
      title: topic.label,
      body: '' +
        '<div class="resultcard' + (urgent ? ' resultcard--crit' : '') + '">' +
          '<p class="label">What to do</p>' +
          '<div class="route__head" style="font-size:17px">' + esc(topic.headline) + '</div>' +
        '</div>' +
        '<a class="btn ' + (urgent ? 'btn--danger' : 'btn--primary') + ' btn--block bigbtn" href="' +
          telHref(target.number) + '">' + icon('phone', 18) + 'Call ' + esc(target.label) + '</a>' +
        '<p class="small muted" style="margin:-4px 0 0;text-align:center">' + esc(target.name) + '</p>' +
        '<div class="saybox"><strong>Say this:</strong> ' + esc(topic.say) + '</div>' +
        '<ul class="donelist">' +
          (topic.steps || []).map(function (st) {
            return '<li>' + icon('check', 15) + '<span>' + esc(st) + '</span></li>';
          }).join('') +
        '</ul>' +
        (topic.startGuide
          ? '<button class="btn btn--block" type="button" data-action="open-sheet" data-sheet="evacuate">' +
            'Open the walk-out guide</button>' : '') +
        (topic.startReport
          ? '<button class="btn btn--block" type="button" data-action="open-sheet" data-sheet="report">' +
            'Report the noise instead</button>' : '') +
        '<button class="btn btn--block" type="button" data-action="sheet-step" data-step="0">' +
          'That is not it, go back</button>'
    };
  }

  function sheetReport() {
    var step = ui.sheet.step || 0;
    var draft = ui.draft || (ui.draft = {});

    if (step === 0) {
      var open = allSpaceStates().filter(function (x) { return !x.space.closed; });
      /* No passcode, no account, no RA. This is the residents' half. */
      return {
        title: 'Where are you?',
        body: '' +
          '<p class="small muted" style="margin:0">Your report tells everyone else whether it is ' +
            'worth the walk. It is anonymous.</p>' +
          '<div class="optionlist">' +
            open.map(function (x) {
              return '<button class="option" type="button" data-action="report-space" data-space="' +
                esc(x.space.id) + '">' +
                '<span class="option__text">' + esc(x.space.name) +
                  '<span class="option__sub">' + esc(x.space.where) + ' &middot; ' +
                  esc(seatsText(x)) + '</span></span>' +
                icon('chevron', 16) + '</button>';
            }).join('') +
          '</div>'
      };
    }

    if (step === 1) {
      var space = spaceById(draft.spaceId);
      if (!space) return { title: 'Report', body: '<p class="empty">That space is gone.</p>' };
      if (draft.seats === undefined) {
        var prev = Store.latestFor(space.id);
        draft.seats = prev && typeof prev.seatsOpen === 'number' ? prev.seatsOpen : Math.round(space.seats / 2);
      }
      return {
        title: space.name,
        body: '' +
          '<div>' +
            '<p class="label">How loud is it?</p>' +
            '<div class="cluster">' +
              (C().noiseLevels || []).map(function (n) {
                return '<button class="btn grow" type="button" data-action="report-noise" data-noise="' +
                  esc(n.id) + '" aria-pressed="' + (draft.noise === n.id ? 'true' : 'false') +
                  '" style="min-height:50px">' + esc(n.label) + '</button>';
              }).join('') +
            '</div>' +
          '</div>' +
          '<div class="slider">' +
            '<div class="slider__head">' +
              '<label class="label" style="margin:0" for="seats-range">Seats open</label>' +
              '<span class="slider__value" id="seats-value">' + draft.seats + ' of ' + space.seats + '</span>' +
            '</div>' +
            '<input class="range" id="seats-range" type="range" min="0" max="' + space.seats +
              '" step="1" value="' + draft.seats + '" aria-describedby="seats-value">' +
            '<p class="slider__hint">Roughly is fine. Drag it to what you can see.</p>' +
          '</div>' +
          '<button class="btn btn--primary btn--block bigbtn" type="button" data-action="report-submit"' +
            (draft.noise ? '' : ' disabled aria-disabled="true"') + '>' +
            (draft.noise ? 'Post this report' : 'Pick a noise level first') + '</button>'
      };
    }

    var reported = spaceById(draft.spaceId);
    var state = reported ? spaceState(reported) : null;
    return {
      title: 'Thanks',
      body: '' +
        '<div class="checkedin"><b>Report posted</b>' +
          '<span>It shows for ' + Store.reportTtlMinutes + ' minutes, then expires.</span></div>' +
        (state ? spaceCard(state, C().building || {}) : '') +
        '<button class="btn btn--block" type="button" data-action="sheet-step" data-step="0">' +
          'Report somewhere else</button>' +
        '<button class="btn btn--primary btn--block" type="button" data-action="close-sheet">Done</button>'
    };
  }

  function sheetFindSeat() {
    var ranked = rankedSpaces();
    var best = ranked[0];
    var rest = ranked.slice(1, 4);

    if (!best) {
      return { title: 'Find a seat', body: '<p class="empty">Every space is closed right now.</p>' };
    }

    return {
      title: 'Find a seat',
      body: '' +
        '<div class="resultcard">' +
          '<p class="label">Best bet right now</p>' +
          '<div class="route__head" style="font-size:18px">' + esc(best.space.name) + '</div>' +
          '<p class="small muted" style="margin:6px 0 0">' + esc(best.space.where) + ' &mdash; ' +
            esc(spaceReason(best)) + '.</p>' +
          '<div class="cluster" style="margin-top:11px">' +
            '<button class="btn btn--sm" type="button" data-action="open-sheet" data-sheet="report" ' +
              'data-space="' + esc(best.space.id) + '">I am there, report it</button>' +
          '</div>' +
        '</div>' +
        '<p class="label" style="margin:0">Also open</p>' +
        '<div class="optionlist">' +
          rest.map(function (x) {
            return '<button class="option" type="button" data-action="open-sheet" data-sheet="report" ' +
              'data-space="' + esc(x.space.id) + '">' +
              '<span class="option__text">' + esc(x.space.name) +
                '<span class="option__sub">' + esc(spaceReason(x)) + '</span></span>' +
              icon('chevron', 16) + '</button>';
          }).join('') +
        '</div>' +
        '<p class="footnote" style="margin:0">Ranked on how quiet it is, then free seats, then how ' +
          'recently somebody actually looked.</p>'
    };
  }

  function fillTemplate(text) {
    var cfg = C(), b = cfg.building || {};
    var room = myRoom();
    var stair = nearestExitStair(room);
    var feet = stair ? exitDistances(room)[stair.letter] : null;
    return String(text || '')
      .replace('{stair}', stair ? 'Stair ' + stair.letter + (feet ? ', ' + feet + ' ft' : '') : 'the nearest exit stair')
      .replace('{directions}', stair ? directionTo(stair, room) : 'Follow the exit signs')
      .replace('{exitsTo}', stair ? stair.exitsTo : 'outside')
      .replace('{muster}', b.musterPoint || 'the muster point')
      .replace('{musterNote}', b.musterNote || '');
  }

  function sheetEvacuate() {
    var s = Store.get();
    var cfg = C();
    var steps = (cfg.evacuation || {}).steps || [];
    var step = ui.sheet.step || 0;
    var room = myRoom();
    var stair = nearestExitStair(room);

    if (s.checkIn) {
      return {
        title: 'Checked in',
        body: '' +
          '<div class="checkedin"><b>You are checked in</b>' +
            '<span>At ' + esc(fmtClock(s.checkIn.at)) +
            (s.checkIn.room ? ' from room ' + esc(s.checkIn.room) : '') + '</span></div>' +
          '<p class="small muted" style="margin:0">Stay at ' + esc((cfg.building || {}).musterPoint) +
            ' until the all-clear is posted. Do not go back inside for anything.</p>' +
          '<button class="btn btn--block" type="button" data-action="uncheck-in">' +
            'I am not there after all</button>' +
          '<button class="btn btn--primary btn--block" type="button" data-action="close-sheet">Close</button>'
      };
    }

    if (step >= steps.length) step = steps.length - 1;
    var cur = steps[step];
    var pct = Math.round((step / steps.length) * 100);

    /* What the phone says out loud. Step number first, so someone who is not
       looking still knows where they are in the list, then the instruction
       and the reason for it, which is the part people skip when reading. */
    var spoken = 'Step ' + (step + 1) + ' of ' + steps.length + '. ' +
      fillTemplate(cur.title) + '. ' + fillTemplate(cur.detail);

    var body = '';

    if (Speech.supported()) {
      body += '' +
        '<div class="listen' + (Speech.on() ? ' listen--on' : '') + '">' +
          '<button class="btn btn--sm grow" type="button" data-action="speak-toggle" ' +
            'aria-pressed="' + (Speech.on() ? 'true' : 'false') + '">' + icon('speaker', 16) +
            (Speech.on() ? 'Reading each step aloud' : 'Read the steps aloud') + '</button>' +
          (Speech.on()
            ? '<button class="btn btn--sm" type="button" data-action="speak-again">Again</button>'
            : '') +
        '</div>' +
        (Speech.on()
          ? '<p class="footnote" style="margin:0">Keep the phone in your hand at your side. ' +
            'Every word it says is on this screen too.</p>'
          : '');
    }

    body += '' +
      '<div class="progress">' +
        '<div class="progress__track"><div class="progress__bar" style="width:' + pct + '%"></div></div>' +
        '<span class="progress__count">' + (step + 1) + ' of ' + steps.length + '</span>' +
      '</div>' +
      '<div class="stepcard">' +
        '<div class="stepcard__n">Step ' + (step + 1) + '</div>' +
        '<h3 class="stepcard__title">' + esc(fillTemplate(cur.title)) + '</h3>' +
        '<p class="stepcard__detail">' + esc(fillTemplate(cur.detail)) + '</p>' +
      '</div>';

    if (cur.showPlan && stair) {
      var info = roomInfo(room);
      if (info) {
        body += '<div class="card">' +
          renderPlan(info.floor, {
            interactive: false,
            routeStair: stair.letter,
            legend: false
          }) + '</div>';
      }
    }

    body += cur.final
      ? '<button class="btn btn--primary btn--block bigbtn" type="button" data-action="evac-checkin">' +
        icon('check', 18) + 'I am at the muster point</button>'
      : '<button class="btn btn--primary btn--block bigbtn" type="button" data-action="evac-next">' +
        'Done, next step</button>';

    if (step > 0) {
      body += '<button class="btn btn--block" type="button" data-action="sheet-step" data-step="' +
        (step - 1) + '">Back a step</button>';
    }

    if (steps.length) {
      body += '<ul class="donelist">' +
        steps.map(function (st, i) {
          var done = i < step;
          return '<li class="' + (i === step ? 'is-next' : '') + '">' +
            (done ? icon('check', 15) : '<span style="width:15px"></span>') +
            '<span>' + esc(fillTemplate(st.title)) + '</span></li>';
        }).join('') + '</ul>';
    }

    if (!s.alert) {
      body += '<p class="footnote" style="margin:0">No alarm is sounding. This is a practice run, ' +
        'so nothing is reported to the RA.</p>';
    }

    return {
      title: s.alert ? 'Get out now' : 'Walk-out practice',
      body: body,
      speak: spoken
    };
  }

  /* ---- the staff door -------------------------------------------------- */

  function staffBody(opts) {
    var access = C().staffAccess || {};
    var then = opts && opts.thenStep;
    return {
      title: 'Staff passcode',
      body: '' +
        '<p class="small muted" style="margin:0">Only RA staff can post an alert, set the duty ' +
          'status, or add and cancel events. Everything else in the app works without this.</p>' +
        '<form id="staff-form"' + (then === undefined ? '' : ' data-then="' + then + '"') + '>' +
          '<div class="field">' +
            '<label for="staff-code">Passcode</label>' +
            '<input class="input" id="staff-code" type="text" inputmode="numeric" ' +
              'autocomplete="off" maxlength="12" placeholder="4 digits">' +
          '</div>' +
          '<p class="field__err" id="staff-err" hidden>That is not the staff passcode.</p>' +
          '<button class="btn btn--primary btn--block" type="submit" style="margin-top:10px">' +
            'Unlock staff mode</button>' +
        '</form>' +
        '<p class="footnote" style="margin:0">' + esc(access.hint || '') +
          '. This is a prototype gate, not security: the passcode ships inside a file your ' +
          'browser downloads. A deployment checks your university login on a server instead.</p>'
    };
  }

  function sheetStaff() { return staffBody(); }

  /* ---- book a room through Outlook -------------------------------------- */

  function sheetBook() {
    var step = ui.sheet.step || 0;
    var bcfg = bookingCfg();
    var rooms = bookableSpaces();
    var draft = ui.draft || (ui.draft = {
      spaceId: (ui.sheet.params || {}).space || null,
      date: isoDate(today()),
      time: '19:00',
      minutes: bcfg.defaultMinutes || 60
    });

    if (step === 0) {
      return {
        title: 'Which room?',
        body: '' +
          '<p class="small muted" style="margin:0">These are the spaces you have to reserve by ' +
            'putting them in an Outlook event. Everything else is first come, first served.</p>' +
          '<div class="optionlist">' +
            rooms.map(function (sp) {
              return '<button class="option option--accent" type="button" data-action="book-space" ' +
                'data-space="' + esc(sp.id) + '">' +
                '<span class="option__text">' + esc(sp.name) +
                  '<span class="option__sub">' + esc(sp.where) + ' &middot; ' + sp.seats +
                    ' seats &middot; up to ' + Math.round((sp.booking.maxMinutes || 60) / 60) +
                    ' hours</span></span>' +
                icon('chevron', 16) + '</button>';
            }).join('') +
          '</div>' +
          '<p class="footnote" style="margin:0">' + esc(bcfg.availabilityNote || '') + '</p>'
      };
    }

    var space = spaceById(draft.spaceId) || rooms[0];
    if (!space) {
      return { title: 'Book a room', body: '<p class="empty">No rooms in this building take bookings.</p>' };
    }
    var bk = space.booking || {};
    var maxMin = bk.maxMinutes || 120;
    var lengths = (bcfg.lengthOptions || [30, 60, 90, 120]).filter(function (m) { return m <= maxMin; });
    if (draft.minutes > maxMin) draft.minutes = lengths[lengths.length - 1];

    if (step === 1) {
      var days = [];
      for (var i = 0; i < 14; i++) days.push(addDays(today(), i));
      return {
        title: esc(space.name),
        body: '' +
          '<p class="small muted" style="margin:0">Open ' + esc(bk.hours || 'all day') +
            '. The app fills this into Outlook for you in the next step.</p>' +
          '<div class="field">' +
            '<label for="book-date">Day</label>' +
            '<select class="select" id="book-date">' +
              days.map(function (d) {
                var v = isoDate(d);
                return '<option value="' + v + '"' + (v === draft.date ? ' selected' : '') + '>' +
                  esc(fmtDayLong(d)) + (sameDay(d, today()) ? ' (today)' : '') + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<div class="field">' +
            '<label for="book-time">Start</label>' +
            '<select class="select" id="book-time">' +
              timeSlots(bk).map(function (t) {
                return '<option value="' + t[0] + '"' + (t[0] === draft.time ? ' selected' : '') +
                  '>' + esc(t[1]) + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<p class="label" style="margin:4px 0 0">How long</p>' +
          '<div class="chiprow">' +
            lengths.map(function (m) {
              return '<button class="btn btn--sm" type="button" data-action="book-len" data-min="' + m +
                '" aria-pressed="' + (draft.minutes === m ? 'true' : 'false') + '">' +
                (m >= 60 ? (m / 60) + (m === 60 ? ' hour' : ' hours') : m + ' min') + '</button>';
            }).join('') +
          '</div>' +
          (bk.rules && bk.rules.length
            ? '<div class="infobox" style="margin-top:4px"><p class="label">Rules for this room</p>' +
              '<ul class="rulelist">' + bk.rules.map(function (r) {
                return '<li>' + esc(r) + '</li>';
              }).join('') + '</ul></div>'
            : '') +
          '<button class="btn btn--primary btn--block bigbtn" type="button" ' +
            'data-action="book-review">Next: hand it to Outlook</button>' +
          '<button class="btn btn--block" type="button" data-action="sheet-step" data-step="0">' +
            'Pick a different room</button>'
      };
    }

    /* step 2: the handoff */
    var start = bookingStart(draft.date, draft.time);
    var url = outlookComposeUrl(space, start, draft.minutes);
    return {
      title: 'Save it in Outlook',
      body: '' +
        '<div class="resultcard">' +
          '<div class="strongtext">' + esc(space.name) + '</div>' +
          '<p class="small muted" style="margin:4px 0 0">' + esc(fmtDayLong(start)) + ' &middot; ' +
            esc(fmtTimeRange(start, draft.minutes)) + '</p>' +
        '</div>' +
        '<a class="btn btn--primary btn--block bigbtn" href="' + esc(url) + '" ' +
          'target="_blank" rel="noopener" data-action="book-sent" data-space="' + esc(space.id) + '">' +
          icon('calendar', 18) + 'Open this event in Outlook</a>' +
        '<button class="btn btn--block" type="button" data-action="book-ics" data-space="' +
          esc(space.id) + '">Download it instead (.ics)</button>' +
        '<p class="footnote" style="margin:0">' + esc(bcfg.accountNote || '') + '</p>' +
        '<div class="divider"></div>' +
        '<p class="label" style="margin:0">If you would rather do it by hand</p>' +
        '<p class="small muted" style="margin:0">Make a new Outlook event at that time and put ' +
          'this in the Location field, exactly as it reads here.</p>' +
        copyRow('Location', bk.location || space.name) +
        '<ol class="numsteps">' +
          (bcfg.steps || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') +
        '</ol>' +
        '<p class="footnote" style="margin:0">' + esc(bcfg.availabilityNote || '') + '</p>'
    };
  }

  function copyRow(label, value) {
    return '' +
      '<div class="copyrow">' +
        '<span class="copyrow__text">' +
          '<span class="label" style="margin:0">' + esc(label) + '</span>' +
          '<code class="copyrow__value">' + esc(value) + '</code>' +
        '</span>' +
        '<button class="btn btn--sm" type="button" data-action="copy" data-value="' + esc(value) +
          '">Copy</button>' +
      '</div>';
  }

  /* ---- schedule a check-in with a resident ------------------------------ */

  function sheetSchedule() {
    if (!isRa()) return staffBody();

    var step = ui.sheet.step || 0;
    var oo = oneOnOneCfg();
    var duty = dutyStaffFor(today());
    var draft = ui.draft || (ui.draft = {
      residentId: (ui.sheet.params || {}).person || null,
      purposeId: null,
      date: isoDate(addDays(today(), 1)),
      time: '19:00',
      minutes: oo.defaultMinutes || 20,
      place: oo.defaultPlace || ''
    });

    if (step === 0) {
      var all = residentList();
      var mine = all.filter(function (r) { return r.raId === duty.id; });
      var rows = mine.length ? mine : all;
      return {
        title: 'Who with?',
        body: '' +
          '<p class="small muted" style="margin:0">Your wing first. Pick anyone in the hall from ' +
            'the Residents screen if you are covering for someone.</p>' +
          '<div class="optionlist">' +
            rows.map(function (r) {
              var next = Store.nextMeetingFor(r.id);
              return '<button class="option" type="button" data-action="sched-person" ' +
                'data-person="' + esc(r.id) + '">' +
                '<span class="option__text">' + esc(r.name) +
                  '<span class="option__sub">Room ' + esc(r.room) +
                    (next ? ' &middot; already booked for ' + esc(fmtDayShort(new Date(next.at))) : '') +
                  '</span></span>' +
                icon('chevron', 16) + '</button>';
            }).join('') +
          '</div>'
      };
    }

    var person = residentById(draft.residentId);
    if (!person) {
      return { title: 'Schedule a check-in', body: '<p class="empty">No resident picked.</p>' };
    }

    if (step === 1) {
      return {
        title: 'What is it about?',
        body: '' +
          '<p class="small muted" style="margin:0">This is what the note gets filed under later, ' +
            'so it is worth picking the honest one.</p>' +
          '<div class="optionlist">' +
            (oo.purposes || []).map(function (pu) {
              return '<button class="option" type="button" ' +
                'data-action="sched-purpose" data-purpose="' + esc(pu.id) + '">' +
                '<span class="option__text">' + esc(pu.label) +
                  '<span class="option__sub">' + esc((pu.prompts || [])[0] || '') + '</span></span>' +
                icon('chevron', 16) + '</button>';
            }).join('') +
          '</div>'
      };
    }

    if (step === 2) {
      var days = [];
      for (var i = 0; i < 21; i++) days.push(addDays(today(), i));
      return {
        title: 'When and where',
        body: '' +
          '<p class="small muted" style="margin:0">' + esc(purposeLabel(draft.purposeId)) +
            ' with ' + esc(person.name) + ', room ' + esc(person.room) + '.</p>' +
          '<div class="field">' +
            '<label for="sch-date">Day</label>' +
            '<select class="select" id="sch-date">' +
              days.map(function (d) {
                var v = isoDate(d);
                return '<option value="' + v + '"' + (v === draft.date ? ' selected' : '') + '>' +
                  esc(fmtDayLong(d)) + (sameDay(d, today()) ? ' (today)' : '') + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<div class="field">' +
            '<label for="sch-time">Start</label>' +
            '<select class="select" id="sch-time">' +
              timeSlots({}).map(function (t) {
                return '<option value="' + t[0] + '"' + (t[0] === draft.time ? ' selected' : '') +
                  '>' + esc(t[1]) + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<div class="field">' +
            '<label for="sch-place">Where</label>' +
            '<select class="select" id="sch-place">' +
              (oo.places || []).map(function (pl) {
                return '<option value="' + esc(pl) + '"' + (pl === draft.place ? ' selected' : '') +
                  '>' + esc(pl) + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<p class="label" style="margin:4px 0 0">How long</p>' +
          '<div class="chiprow">' +
            [15, 20, 30, 45].map(function (m) {
              return '<button class="btn btn--sm" type="button" data-action="sched-len" data-min="' +
                m + '" aria-pressed="' + (draft.minutes === m ? 'true' : 'false') + '">' +
                m + ' min</button>';
            }).join('') +
          '</div>' +
          '<button class="btn btn--primary btn--block bigbtn" type="button" ' +
            'data-action="sched-save">Book it</button>'
      };
    }

    /* step 3: booked, and the optional handoff to Outlook */
    var start = bookingStart(draft.date, draft.time);
    var pu = purposeById(draft.purposeId);
    var link = composeLink({
      subject: purposeLabel(draft.purposeId) + ' - ' + person.name,
      start: start,
      minutes: draft.minutes,
      location: draft.place,
      body: 'Check-in booked through DormLink with ' + person.name + ', room ' + person.room +
        '.\n\nNotes from this conversation go in DormLink, not here.',
      to: person.email || ''
    });

    return {
      title: 'Booked',
      body: '' +
        '<div class="resultcard">' +
          '<div class="strongtext">' + esc(person.name) + ' &middot; ' +
            esc(fmtDayLong(start)) + ' at ' + esc(fmtClock(start.getTime())) + '</div>' +
          '<p class="small muted" style="margin:4px 0 0">' + esc(purposeLabel(draft.purposeId)) +
            ' &middot; ' + esc(draft.place) + ' &middot; ' + draft.minutes + ' min</p>' +
        '</div>' +
        (pu && pu.prompts
          ? '<p class="label" style="margin:0">Things to ask</p>' +
            '<ul class="rulelist">' + pu.prompts.map(function (q) {
              return '<li>' + esc(q) + '</li>';
            }).join('') + '</ul>'
          : '') +
        '<a class="btn btn--block" href="' + esc(link) + '" target="_blank" rel="noopener">' +
          icon('calendar', 17) + 'Also put it in Outlook' +
          (person.email ? ' and invite ' + esc(firstName(person.name)) : '') + '</a>' +
        '<p class="footnote" style="margin:0">A person, unlike a room, does get invited: Outlook ' +
          'opens with ' + esc(person.email || 'their address') + ' on the To line, and sending it ' +
          'is what tells them.</p>' +
        '<button class="btn btn--primary btn--block" type="button" data-action="close-sheet">' +
          'Done</button>'
    };
  }

  /* ---- keyboard shortcuts ---------------------------------------------- */

  function sheetKeys() {
    var rows = [
      ['1 &ndash; 5', 'Jump to a tab, left to right'],
      ['B', 'Book a room'],
      ['P', 'Residents, when staff mode is on'],
      ['R', 'Report a study space'],
      ['F', 'Find me a seat'],
      ['H', 'Get help deciding who to call'],
      ['E', 'Walk me out, step by step'],
      [',', 'Settings'],
      ['?', 'This list'],
      ['Esc', 'Close whatever is open']
    ];
    return {
      title: 'Keyboard shortcuts',
      body: '' +
        '<p class="small muted" style="margin:0">On a computer. Shortcuts are ignored while you ' +
          'are typing in a field.</p>' +
        '<ul class="keylist">' +
          rows.map(function (r) {
            return '<li><kbd>' + r[0] + '</kbd><span>' + esc(r[1]) + '</span></li>';
          }).join('') +
        '</ul>'
    };
  }

  /* ---- RA: add an event ------------------------------------------------- */

  function sheetAddEvent() {
    var cfg = C();
    if (!isRa()) return staffBody();
    var days = [];
    for (var i = 0; i < 60; i++) days.push(addDays(today(), i));
    return {
      title: 'Add an event',
      body: '' +
        '<p class="small muted" style="margin:0">It appears on the calendar for everyone in the ' +
          'building straight away, and residents can RSVP to it.</p>' +
        '<form id="event-form" class="stack">' +
          '<div class="field">' +
            '<label for="ev-title">What is it</label>' +
            '<input class="input" id="ev-title" type="text" maxlength="70" required ' +
              'placeholder="Floor meeting: spring room selection">' +
          '</div>' +
          '<div class="field">' +
            '<label for="ev-date">Day</label>' +
            '<select class="select" id="ev-date">' +
              days.map(function (d) {
                return '<option value="' + isoDate(d) + '">' + esc(fmtDayLong(d)) + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<div class="field">' +
            '<label for="ev-time">Time</label>' +
            '<select class="select" id="ev-time">' +
              timeSlots({}).map(function (t) {
                return '<option value="' + esc(t[1]) + '"' +
                  (t[0] === '19:00' ? ' selected' : '') + '>' + esc(t[1]) + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<div class="field">' +
            '<label for="ev-where">Where</label>' +
            '<input class="input" id="ev-where" type="text" maxlength="60" required ' +
              'placeholder="3 East lounge">' +
          '</div>' +
          '<div class="field">' +
            '<label for="ev-scope">Who it is for</label>' +
            '<input class="input" id="ev-scope" type="text" maxlength="30" value="Hall-wide">' +
          '</div>' +
          '<div class="field">' +
            '<label for="ev-note">Anything else (optional)</label>' +
            '<input class="input" id="ev-note" type="text" maxlength="90" ' +
              'placeholder="Ends before quiet hours">' +
          '</div>' +
          '<button class="btn btn--primary btn--block" type="submit">Post to the calendar</button>' +
        '</form>'
    };
  }

  function sheetRaConsole() {
    /* Nothing in the resident UI opens this, but the check belongs here too:
       the only way in is through the passcode. */
    if (!isRa()) return staffBody();
    var s = Store.get(), cfg = C();
    var duty = dutyStaffFor(today());
    var live = Store.liveReports().length;

    var body = '' +
      '<p class="label" style="margin:0">Your status</p>' +
      '<div class="statusgrid" role="group" aria-label="Your availability">' +
        (cfg.statusStates || []).map(function (o) {
          var on = o.id === s.status.state;
          return '<button class="statusopt" type="button" data-action="set-status" data-state="' +
            esc(o.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
            esc(o.raLabel) + (on ? ' &#10003;' : '') + '</button>';
        }).join('') +
      '</div>' +
      '<form id="note-form">' +
        '<div class="field">' +
          '<label for="status-note">Where you are (residents see this)</label>' +
          '<input class="input" id="status-note" type="text" maxlength="90" value="' +
            esc(s.status.note) + '" placeholder="Second-floor lounge">' +
        '</div>' +
        '<button class="btn btn--block" type="submit" style="margin-top:8px">Save note</button>' +
      '</form>' +
      '<p class="footnote" style="margin:0">Last changed ' + esc(relTime(s.status.at)) +
        '. In a real deployment this resets to &ldquo;Out of the building&rdquo; at ' +
        esc((cfg.shift || {}).end) + '.</p>' +
      '<div class="divider"></div>';

    if (s.alert) {
      body += '' +
        '<p class="label" style="margin:0">Active alert</p>' +
        '<div class="resultcard resultcard--crit">' +
          '<div class="strongtext">' + esc(s.alert.headline) + '</div>' +
          '<p class="small muted" style="margin:4px 0 0">' + esc(elapsed(s.alert.at)) + ' &middot; ' +
            (s.alert.updates || []).length + ' updates' +
            (s.checkIn ? ' &middot; you are checked in' : '') + '</p>' +
        '</div>' +
        '<form id="update-form">' +
          '<div class="field">' +
            '<label for="update-text">Add an update residents will see</label>' +
            '<input class="input" id="update-text" type="text" ' +
              'placeholder="3 East and 4 East sweep clear" maxlength="140" required>' +
          '</div>' +
          '<button class="btn btn--primary btn--block" type="submit" style="margin-top:8px">' +
            'Post update</button>' +
        '</form>' +
        '<button class="btn btn--danger btn--block" type="button" id="allclear-btn">Post all clear</button>' +
        '<p class="footnote" style="margin:0">Only post the all-clear once ' +
          esc((cfg.contacts || {}).policeName) + ' has given it.</p>';
    } else {
      var opts = (cfg.alertTemplates || []).map(function (t) {
        return '<option value="' + esc(t.id) + '">' + esc(t.label) + '</option>';
      }).join('');
      body += '' +
        '<p class="label" style="margin:0">Post an alert</p>' +
        '<form id="alert-form" class="stack">' +
          '<div class="field">' +
            '<label for="alert-template">What is happening</label>' +
            '<select class="select" id="alert-template">' + opts + '</select>' +
          '</div>' +
          '<div class="field">' +
            '<label for="alert-location">Where (required)</label>' +
            '<input class="input" id="alert-location" type="text" ' +
              'placeholder="Zone 2, 3rd floor east" maxlength="80" required>' +
          '</div>' +
          '<div class="field">' +
            '<label for="alert-detail">Anything residents need to know (optional)</label>' +
            '<textarea class="textarea" id="alert-detail" maxlength="240" ' +
              'placeholder="Stair B is blocked, use Stair C"></textarea>' +
          '</div>' +
          '<button class="btn btn--danger btn--block bigbtn" type="submit">' +
            'Post to everyone in the building</button>' +
        '</form>' +
        '<p class="footnote" style="margin:0">The exit route, muster point and refuge instructions ' +
          'are attached automatically, so an alert cannot go out without them.</p>';
    }

    /* Check-ins have a screen of their own, but the duty console is where an
       RA looks first, so the count belongs here. */
    var soon = Store.upcomingMeetings();
    var flags = Store.openFollowUps();
    body += '' +
      '<div class="divider"></div>' +
      '<p class="label" style="margin:0">Your residents</p>' +
      '<a class="btn btn--block" href="#people" data-action="close-sheet-go" data-go="#people">' +
        icon('people', 17) +
        (soon.length ? soon.length + ' check-' + (soon.length === 1 ? 'in' : 'ins') + ' booked'
          : 'Schedule a check-in') +
        (flags.length ? ' \u00b7 ' + flags.length + ' to follow up' : '') +
      '</a>' +

    /* Events are RA-only to change, so the controls live in here with the
       rest of the staff writes. */
      '';
    var mine = Store.addedEvents();
    body += '' +
      '<div class="divider"></div>' +
      '<p class="label" style="margin:0">Events</p>' +
      '<button class="btn btn--block" type="button" data-action="open-sheet" data-sheet="addevent">' +
        'Add an event to the calendar</button>' +
      (mine.length
        ? '<ul class="donelist">' + mine.map(function (ev) {
            return '<li>' + icon('check', 15) + '<span>' + esc(ev.title) + ' &middot; ' +
              esc(fmtDayShort(eventDate(ev))) + '</span></li>';
          }).join('') + '</ul>'
        : '<p class="footnote" style="margin:0">Cancel an event from its card on the calendar.</p>') +
      (function () {
        /* Cancelling is one tap on a public calendar, so it has to be
           reversible. Anything taken down is listed here until it is put back. */
        var gone = cancelledEvents();
        if (!gone.length) return '';
        return '<p class="label" style="margin:10px 0 0">Taken down</p>' +
          '<div class="stack">' + gone.map(function (ev) {
            return '<div class="spread">' +
              '<span class="grow small">' + esc(ev.title) + ' &middot; ' +
                esc(fmtDayShort(eventDate(ev))) + '</span>' +
              '<button class="btn btn--sm" type="button" data-action="restore-event" ' +
                'data-event="' + esc(ev.id) + '">Put it back</button>' +
            '</div>';
          }).join('') + '</div>';
      })() +
      '<div class="divider"></div>' +
      '<p class="label" style="margin:0">Right now</p>' +
      '<ul class="donelist">' +
        '<li>' + icon('check', 15) + '<span>' + live + ' live study-space ' +
          (live === 1 ? 'report' : 'reports') + '</span></li>' +
        '<li>' + icon('check', 15) + '<span>On duty: ' + esc(duty.name) + '</span></li>' +
      '</ul>' +
      '<p class="footnote" style="margin:0">A muster-point roster needs a backend: this browser can ' +
        'only see its own check-in.</p>' +
      '<div class="divider"></div>' +
      '<button class="btn btn--block" type="button" data-action="ra-lock">' +
        'Turn staff mode off</button>' +
      '<p class="footnote" style="margin:0">Do this when you hand the duty phone over.</p>';

    return { title: 'Duty controls', body: body };
  }

  var SHEETS = {
    setup: sheetSetup,
    help: sheetHelp,
    report: sheetReport,
    findseat: sheetFindSeat,
    evacuate: sheetEvacuate,
    raconsole: sheetRaConsole,
    staff: sheetStaff,
    book: sheetBook,
    schedule: sheetSchedule,
    addevent: sheetAddEvent,
    keys: sheetKeys
  };

  /* ----------------------------------------------------------- the router */

  var ui = {
    exitFloor: null,
    exitSel: null,
    month: null,
    selected: null,
    studyFilter: 'all',
    peopleScope: 'mine',
    personSel: null,
    sheet: null,
    draft: null,
    lastFocus: null
  };

  var ROUTES = {
    now: { render: viewHome, tab: 'now' },
    alert: { render: viewAlert, tab: 'now' },
    oncall: { render: viewOnCall, tab: 'oncall' },
    exits: { render: viewExits, tab: 'exits' },
    /* Study and Book are two halves of one question — where can I go? — so
       they share the Spaces tab and a segmented control between them. */
    study: { render: viewStudy, tab: 'study' },
    rooms: { render: viewRooms, tab: 'study' },
    people: { render: viewPeople, tab: 'people' },
    events: { render: viewEvents, tab: 'events' },
    settings: { render: viewSettings, tab: 'settings' }
  };

  function routeName() {
    var h = String(window.location.hash || '').replace(/^#/, '');
    return ROUTES[h] ? h : 'now';
  }

  function currentTheme() {
    try { return window.localStorage.getItem(THEME_KEY) || 'auto'; } catch (e) { return 'auto'; }
  }

  function applyTheme(t) {
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    try { window.localStorage.setItem(THEME_KEY, t); } catch (e) { /* ignore */ }
  }

  function renderBanner() {
    var slot = byId('bannerslot');
    var s = Store.get();
    if (!s.alert || routeName() === 'alert') { slot.innerHTML = ''; return; }
    slot.innerHTML = '' +
      '<a class="banner" href="#alert">' + icon('warn', 17) +
        '<span class="grow">' + esc(s.alert.headline) + '</span>' +
        '<span class="banner__when">' + esc(elapsed(s.alert.at)) + '</span>' +
      '</a>';
  }

  function renderSheet() {
    var host = byId('sheet');
    if (!ui.sheet) {
      host.hidden = true;
      document.body.classList.remove('sheet-open');
      return;
    }
    var fn = SHEETS[ui.sheet.name];
    if (!fn) { ui.sheet = null; renderSheet(); return; }
    var out = fn();
    byId('sheet-title').textContent = out.title;
    byId('sheet-body').innerHTML = out.body;
    host.hidden = false;
    document.body.classList.add('sheet-open');
    bindSheet();

    /* A sheet that wants to be heard says so. Guarded by what was last
       spoken, so a re-render for any other reason does not repeat it. */
    if (out.speak && Speech.on()) {
      if (ui.spoken !== out.speak) { ui.spoken = out.speak; Speech.say(out.speak); }
    } else if (!out.speak) {
      ui.spoken = null;
    }
  }

  function render(opts) {
    var name = routeName();
    var out = ROUTES[name].render();

    byId('appbar-title').innerHTML = out.title;
    byId('appbar-sub').innerHTML = out.sub || '';
    byId('view').innerHTML = out.html;
    bindView();

    /* The Residents tab is staff-only. Hiding it keeps the bottom bar from
       showing residents a door they cannot open; the route checks too. */
    var peopleTab = document.querySelector('.tab[data-tab="people"]');
    if (peopleTab) peopleTab.hidden = !isRa();

    var tabs = document.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) {
      if (tabs[i].getAttribute('data-tab') === ROUTES[name].tab) tabs[i].setAttribute('aria-current', 'page');
      else tabs[i].removeAttribute('aria-current');
    }

    renderBanner();
    renderSheet();

    if (opts && opts.focus) {
      byId('view').focus();
      window.scrollTo(0, 0);
    }
  }

  /* Forms that live in a view rather than a sheet have to be rebound after
     every render, same as the sheet ones. */
  function bindView() {
    var form = byId('note-add-form');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var text = byId('note-text').value;
      if (!String(text).trim()) { byId('note-text').focus(); return; }
      var made = Store.addNote({
        residentId: form.getAttribute('data-person'),
        meetingId: form.getAttribute('data-meeting'),
        text: text,
        followUp: byId('note-followup').checked,
        by: dutyStaffFor(today()).name
      });
      if (!made) { openSheet('staff'); return; }
      render();
      toast('Note saved');
    });
  }

  /* ---- sheet plumbing --------------------------------------------------- */

  function openSheet(name, params) {
    ui.lastFocus = document.activeElement;
    ui.sheet = { name: name, params: params || {}, step: 0 };
    if (name === 'report' && params && params.space) {
      ui.draft = { spaceId: params.space };
      ui.sheet.step = 1;
    } else if (name === 'report') {
      ui.draft = {};
    } else if (name === 'book') {
      var bcfg = bookingCfg();
      ui.draft = {
        spaceId: (params && params.space) || null,
        date: isoDate(today()),
        time: '19:00',
        minutes: bcfg.defaultMinutes || 60
      };
      if (ui.draft.spaceId) ui.sheet.step = 1;
    } else if (name === 'schedule') {
      var oo = oneOnOneCfg();
      ui.draft = {
        residentId: (params && params.person) || null,
        purposeId: null,
        date: isoDate(addDays(today(), 1)),
        time: '19:00',
        minutes: oo.defaultMinutes || 20,
        place: oo.defaultPlace || ''
      };
      if (ui.draft.residentId) ui.sheet.step = 1;
    } else if (name === 'setup') {
      ui.draft = null;
    }
    try { history.pushState({ dlSheet: name }, ''); } catch (e) { /* ignore */ }
    render();
    focusSheet();
  }

  function closeSheet(viaHistory) {
    if (!ui.sheet) return;
    Speech.stop();
    ui.spoken = null;
    ui.sheet = null;
    ui.draft = null;
    render();
    if (ui.lastFocus && ui.lastFocus.focus) {
      try { ui.lastFocus.focus(); } catch (e) { /* ignore */ }
    }
    if (!viaHistory) {
      try {
        if (history.state && history.state.dlSheet) history.back();
      } catch (e) { /* ignore */ }
    }
  }

  function setStep(n) {
    if (!ui.sheet) return;
    ui.sheet.step = n;
    render();
    focusSheet();
  }

  function focusSheet() {
    var panel = byId('sheet-panel');
    if (!panel || byId('sheet').hidden) return;
    var title = byId('sheet-title');
    title.setAttribute('tabindex', '-1');
    title.focus();
    byId('sheet-body').scrollTop = 0;
  }

  function trapTab(e) {
    if (!ui.sheet || e.key !== 'Tab') return;
    var panel = byId('sheet-panel');
    var items = panel.querySelectorAll(
      'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (!items.length) return;
    var first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function bindSheet() {
    var alertForm = byId('alert-form');
    if (alertForm) {
      alertForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var loc = byId('alert-location').value.trim();
        if (!loc) { byId('alert-location').focus(); return; }
        Store.postAlert({
          templateId: byId('alert-template').value,
          location: loc,
          detail: byId('alert-detail').value.trim(),
          postedBy: dutyStaffFor(today()).name
        });
        closeSheet();
        toast('Alert posted to the building');
      });
    }

    var updateForm = byId('update-form');
    if (updateForm) {
      updateForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var text = byId('update-text').value.trim();
        if (!text) return;
        Store.addUpdate(text, dutyStaffFor(today()).name);
        render();
        toast('Update posted');
      });
    }

    var allClear = byId('allclear-btn');
    if (allClear) {
      allClear.addEventListener('click', function () {
        Store.clearAlert(dutyStaffFor(today()).name);
        closeSheet();
        toast('All clear posted');
      });
    }

    var noteForm = byId('note-form');
    if (noteForm) {
      noteForm.addEventListener('submit', function (e) {
        e.preventDefault();
        Store.setStatus(Store.get().status.state, byId('status-note').value.trim());
        render();
        toast('Note saved');
      });
    }

    var staffForm = byId('staff-form');
    if (staffForm) {
      staffForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var field = byId('staff-code');
        if (Store.raUnlock(field.value)) {
          var then = staffForm.getAttribute('data-then');
          if (then === null) { closeSheet(); render(); }
          else setStep(Number(then));
          toast('Staff mode on');
        } else {
          byId('staff-err').hidden = false;
          field.value = '';
          field.focus();
        }
      });
    }

    var eventForm = byId('event-form');
    if (eventForm) {
      eventForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var title = byId('ev-title').value.trim();
        var where = byId('ev-where').value.trim();
        if (!title || !where) return;
        var made = Store.addEvent({
          title: title,
          where: where,
          date: byId('ev-date').value,
          time: byId('ev-time').value,
          scope: byId('ev-scope').value.trim() || 'Hall-wide',
          note: byId('ev-note').value.trim(),
          hostId: (dutyStaffFor(today()) || {}).id || '',
          postedBy: dutyStaffFor(today()).name
        });
        if (!made) { toast('Staff mode is off'); return; }
        ui.selected = parseDate(made.date);
        ui.month = new Date(ui.selected.getFullYear(), ui.selected.getMonth(), 1);
        closeSheet();
        if (routeName() !== 'events') window.location.hash = '#events';
        else render();
        toast('Posted to the calendar');
      });
    }

    /* Every select inside a flow writes straight back to the draft. A chip
       tap re-renders the sheet from the draft, so a select that only held its
       value in the DOM would silently snap back. */
    [['book-date', 'date'], ['book-time', 'time'],
     ['sch-date', 'date'], ['sch-time', 'time'], ['sch-place', 'place']
    ].forEach(function (pair) {
      var el = byId(pair[0]);
      if (!el) return;
      el.addEventListener('change', function () {
        if (ui.draft) ui.draft[pair[1]] = el.value;
      });
    });

    var range = byId('seats-range');
    if (range) {
      range.addEventListener('input', function () {
        var space = spaceById((ui.draft || {}).spaceId);
        ui.draft.seats = Number(range.value);
        byId('seats-value').textContent = range.value + ' of ' + (space ? space.seats : '');
      });
    }
  }

  /* ---- delegated actions ------------------------------------------------ */

  function onAction(action, el) {
    var d = function (k) { return el.getAttribute('data-' + k); };

    if (action === 'open-sheet') {
      openSheet(d('sheet'), { space: d('space') });
      return;
    }
    if (action === 'close-sheet') { closeSheet(); return; }
    if (action === 'close-sheet-go') {
      /* Leave the sheet behind without unwinding history, so the hash change
         below is not undone by the back navigation. */
      ui.sheet = null;
      ui.draft = null;
      window.location.hash = d('go');
      render();
      return;
    }
    if (action === 'sheet-step') { setStep(Number(d('step'))); return; }

    /* setup */
    if (action === 'setup-floor') { ui.draft.floorId = d('floor'); render(); return; }
    if (action === 'setup-room') {
      var room = d('room');
      Store.setProfile({ room: room, floorId: (roomInfo(room) || {}).floorId || ui.draft.floorId });
      ui.draft.room = room;
      ui.exitFloor = null; ui.exitSel = null;
      setStep(1);
      return;
    }
    if (action === 'setup-skip') { setStep(1); return; }
    if (action === 'setup-role') {
      Store.setProfile({ onboarded: true });
      /* Saying you are staff is not enough: the passcode step comes next. */
      setStep(d('ra') === '1' ? 3 : 2);
      return;
    }

    /* help */
    if (action === 'help-pick') {
      ui.sheet.params.topic = d('topic');
      setStep(1);
      return;
    }

    /* report */
    if (action === 'report-space') { ui.draft = { spaceId: d('space') }; setStep(1); return; }
    if (action === 'report-noise') { ui.draft.noise = d('noise'); render(); return; }
    if (action === 'report-submit') {
      if (!ui.draft.noise) return;
      Store.addReport(ui.draft.spaceId, ui.draft.noise, ui.draft.seats);
      setStep(2);
      toast('Thanks, posted');
      return;
    }

    /* evacuation */
    if (action === 'speak-toggle') {
      var turningOn = !Speech.on();
      Speech.setOn(turningOn);
      ui.spoken = null;
      /* The tap is the gesture iOS wants, so the first line goes out now
         rather than waiting for the next step. */
      render();
      if (!turningOn) toast('Reading aloud is off');
      return;
    }
    if (action === 'speak-again') {
      ui.spoken = null;
      renderSheet();
      return;
    }
    if (action === 'evac-next') { setStep((ui.sheet.step || 0) + 1); return; }
    if (action === 'evac-checkin') {
      Store.checkIn();
      render();
      focusSheet();
      toast('Checked in at the muster point');
      return;
    }
    if (action === 'uncheck-in') { Store.clearCheckIn(); setStep(0); return; }

    /* plan */
    if (action === 'pick-floor') { ui.exitFloor = d('floor'); ui.exitSel = null; render(); return; }
    if (action === 'plan-stair') { ui.exitSel = { kind: 'stair', id: d('stair') }; render(); return; }
    if (action === 'plan-room') { ui.exitSel = { kind: 'room', id: d('room') }; render(); return; }
    if (action === 'set-room') {
      var r = d('room');
      Store.setProfile({ room: r, floorId: (roomInfo(r) || {}).floorId });
      ui.exitSel = { kind: 'room', id: r };
      render();
      toast('Room ' + r + ' is yours now');
      return;
    }

    /* study */
    if (action === 'study-filter') { ui.studyFilter = d('filter'); render(); return; }

    /* residents, check-ins and notes — every one of these is staff-only, and
       the store refuses the write as well if staff mode is off */
    if (action === 'pick-person') {
      ui.personSel = d('person');
      if (routeName() !== 'people') { window.location.hash = '#people'; return; }
      render();
      /* On a phone the person's page stacks below the list, so a tap has to
         take you there; on a computer it is already beside you. */
      if (window.innerWidth < 900) {
        var cols = document.querySelectorAll('.split__col');
        if (cols.length > 1) {
          var smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          cols[1].scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
        }
      }
      return;
    }
    if (action === 'people-scope') { ui.peopleScope = d('scope'); ui.personSel = null; render(); return; }
    if (action === 'sched-person') { ui.draft.residentId = d('person'); setStep(1); return; }
    if (action === 'sched-purpose') { ui.draft.purposeId = d('purpose'); setStep(2); return; }
    if (action === 'sched-len') { ui.draft.minutes = Number(d('min')); render(); return; }
    if (action === 'sched-save') {
      var sd = byId('sch-date'), stm = byId('sch-time'), spl = byId('sch-place');
      if (sd) ui.draft.date = sd.value;
      if (stm) ui.draft.time = stm.value;
      if (spl) ui.draft.place = spl.value;
      var when = bookingStart(ui.draft.date, ui.draft.time);
      var made = Store.scheduleMeeting({
        residentId: ui.draft.residentId,
        at: when.getTime(),
        minutes: ui.draft.minutes,
        place: ui.draft.place,
        purposeId: ui.draft.purposeId,
        by: dutyStaffFor(today()).name
      });
      if (!made) { openSheet('staff'); return; }
      ui.personSel = ui.draft.residentId;
      setStep(3);
      toast('Check-in booked');
      return;
    }
    if (action === 'meeting-done') { Store.setMeetingStatus(d('meeting'), 'done'); render(); toast('Marked as happened'); return; }
    if (action === 'meeting-missed') { Store.setMeetingStatus(d('meeting'), 'missed'); render(); toast('Marked as missed'); return; }
    if (action === 'meeting-delete') { Store.deleteMeeting(d('meeting')); render(); toast('Check-in cancelled'); return; }
    if (action === 'note-flag') { Store.toggleFollowUp(d('note')); render(); return; }
    if (action === 'note-delete') { Store.deleteNote(d('note')); render(); toast('Note deleted'); return; }

    /* booking a room through Outlook */
    if (action === 'book-space') { ui.draft.spaceId = d('space'); setStep(1); return; }
    if (action === 'book-len') { ui.draft.minutes = Number(d('min')); render(); return; }
    if (action === 'book-review') {
      var dateEl = byId('book-date'), timeEl = byId('book-time');
      if (dateEl) ui.draft.date = dateEl.value;
      if (timeEl) ui.draft.time = timeEl.value;
      setStep(2);
      return;
    }
    if (action === 'book-sent') {
      /* The link opens Outlook in a new tab; we only note that it happened,
         because nothing here can see whether the room says yes. */
      var sp = spaceById(d('space'));
      if (sp) {
        Store.addBooking({
          spaceId: sp.id,
          location: (sp.booking || {}).location || sp.name,
          startISO: bookingStart(ui.draft.date, ui.draft.time).toISOString(),
          minutes: ui.draft.minutes
        });
      }
      window.open(el.getAttribute('href'), '_blank', 'noopener');
      /* Straight to the Reserve half of Spaces, where it asks whether you
         saved it. Set the hash rather than unwinding history, so the
         navigation cannot race the sheet's own history entry. */
      ui.sheet = null;
      ui.draft = null;
      if (routeName() !== 'rooms') window.location.hash = '#rooms';
      else render();
      toast('Save it in Outlook to finish');
      return;
    }
    if (action === 'book-ics') {
      var spi = spaceById(d('space'));
      if (spi) {
        downloadIcs(spi, bookingStart(ui.draft.date, ui.draft.time), ui.draft.minutes);
        Store.addBooking({
          spaceId: spi.id,
          location: (spi.booking || {}).location || spi.name,
          startISO: bookingStart(ui.draft.date, ui.draft.time).toISOString(),
          minutes: ui.draft.minutes
        });
        toast('Invite downloaded, open it in Outlook');
      }
      return;
    }
    if (action === 'book-result') {
      Store.setBookingResult(d('id'), d('ok') === '1');
      render();
      return;
    }
    if (action === 'book-forget') { Store.forgetBooking(d('id')); render(); return; }

    if (action === 'copy') {
      var text = d('value') || '';
      var done = function () { toast('Copied'); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { selectFallback(el, text); });
      } else {
        selectFallback(el, text);
      }
      return;
    }

    /* events */
    if (action === 'pick-day') {
      ui.selected = parseDate(d('date'));
      ui.month = new Date(ui.selected.getFullYear(), ui.selected.getMonth(), 1);
      if (routeName() !== 'events') { window.location.hash = '#events'; return; }
      render();
      return;
    }
    if (action === 'month') {
      ui.month = new Date(ui.month.getFullYear(), ui.month.getMonth() + Number(d('delta')), 1);
      render();
      return;
    }
    if (action === 'rsvp') {
      /* Open to every resident. The RSVP is the one thing on this screen a
         resident may change. */
      Store.toggleRsvp(d('event'));
      render();
      toast(Store.isGoing(d('event')) ? 'You are going' : 'Taken off the list');
      return;
    }
    if (action === 'restore-event') {
      Store.restoreEvent(d('event'));
      render();
      toast('Back on the calendar');
      return;
    }
    if (action === 'cancel-event') {
      if (!isRa()) { openSheet('staff'); return; }
      var gone = eventById(d('event'));
      Store.cancelEvent(d('event'));
      render();
      toast(gone ? 'Cancelled: ' + gone.title : 'Event cancelled');
      return;
    }

    /* settings and misc */
    if (action === 'set-status') {
      Store.setStatus(d('state'));
      render();
      toast('Status updated');
      return;
    }
    if (action === 'ra-lock') {
      Store.raLock();
      closeSheet();
      render();
      toast('Staff mode off');
      return;
    }
    if (action === 'dismiss-tour') { Store.setTourSeen(true); render(); return; }
    if (action === 'show-tour') {
      Store.setTourSeen(false);
      window.location.hash = '#now';
      render();
      return;
    }
    if (action === 'set-theme') { applyTheme(d('theme')); render(); return; }
    if (action === 'reset') {
      Store.reset(true);
      ui.studyFilter = 'all';
      ui.exitSel = null;
      render();
      toast('Demo data reset');
      return;
    }
  }

  /* Clipboard access can be refused, and in that case the next best thing is
     to put the text where it can be copied by hand. */
  function selectFallback(el, text) {
    var row = el.closest ? el.closest('.copyrow') : null;
    var code = row ? row.querySelector('.copyrow__value') : null;
    if (code && window.getSelection) {
      var range = document.createRange();
      range.selectNodeContents(code);
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      toast('Selected, press copy on your keyboard');
      return;
    }
    toast(text);
  }

  /* ---- toast ------------------------------------------------------------ */

  var toastTimer = null;
  function toast(msg) {
    var existing = document.querySelector('.toast');
    if (existing) existing.parentNode.removeChild(existing);
    var node = document.createElement('div');
    node.className = 'toast';
    node.setAttribute('role', 'status');
    node.textContent = msg;
    document.body.appendChild(node);
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      if (node.parentNode) node.parentNode.removeChild(node);
    }, 2600);
  }

  /* ---- keyboard, for the people on a laptop ------------------------------
     Single keys, because this is not an editor and there is nothing to type
     on most screens. Anything typed into a field is left alone. */

  var TAB_KEYS = ['now', 'oncall', 'exits', 'study', 'events'];

  function typingInField(target) {
    if (!target || !target.tagName) return false;
    var tag = target.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
  }

  function handleShortcut(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (typingInField(e.target)) return;

    var k = e.key;

    if (k === '?') { e.preventDefault(); openSheet('keys'); return; }
    if (ui.sheet) return;

    if (k >= '1' && k <= '6') {
      var route = TAB_KEYS[Number(k) - 1];
      if (route) { e.preventDefault(); window.location.hash = '#' + route; }
      return;
    }
    if (k === ',') { e.preventDefault(); window.location.hash = '#settings'; return; }

    if (String(k).toLowerCase() === 'p' && isRa()) {
      e.preventDefault();
      window.location.hash = '#people';
      return;
    }
    var sheets = { b: 'book', r: 'report', f: 'findseat', h: 'help', e: 'evacuate' };
    var want = sheets[String(k).toLowerCase()];
    if (want) { e.preventDefault(); openSheet(want); }
  }

  /* ------------------------------------------------------------------ boot */

  function start() {
    applyTheme(currentTheme());

    document.body.addEventListener('click', function (e) {
      var el = e.target.closest ? e.target.closest('[data-action]') : null;
      if (!el) return;
      if (el.hasAttribute('disabled')) return;
      e.preventDefault();
      onAction(el.getAttribute('data-action'), el);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && ui.sheet) { e.preventDefault(); closeSheet(); return; }
      trapTab(e);
      handleShortcut(e);
    });

    window.addEventListener('popstate', function () {
      if (ui.sheet) closeSheet(true);
    });

    window.addEventListener('hashchange', function () { render({ focus: true }); });

    render();

    /* First visit: ask which room is yours rather than guessing. */
    if (!profile().onboarded) openSheet('setup');

    /* Relative times and the elapsed clock stay honest without a reload. */
    window.setInterval(function () {
      if (ui.sheet) return;
      var name = routeName();
      if (name === 'now' || name === 'alert' || name === 'study' || name === 'oncall') render();
      else renderBanner();
    }, 30000);

    if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () { /* offline is a bonus */ });
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
