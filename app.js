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

  function eventById(id) {
    var list = C().events || [];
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
    return (C().events || [])
      .filter(function (ev) { return sameDay(eventDate(ev), date); })
      .sort(function (a, b) { return minutesOfDay(a.time) - minutesOfDay(b.time); });
  }

  function upcomingEvents(n) {
    var now = today();
    return (C().events || [])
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
      calendar: '<rect x="3" y="5" width="14" height="12" rx="2"/><path d="M3 9h14M7 3v3M13 3v3"/>'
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

  function planRoomCell(number, opts) {
    var isYou = opts.youNumber && number === opts.youNumber;
    var isSel = opts.selected && opts.selected.kind === 'room' && opts.selected.id === number;
    var cls = 'plan__cell' + (isYou ? ' plan__cell--you' : '') + (isSel && !isYou ? ' plan__cell--sel' : '');
    var inner = '<span>' + esc(number) + '</span>' + (isYou ? '<span class="plan__you">YOU</span>' : '');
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
    var inner = '<b>' + esc(stair.letter) + '</b><small>' + (isExit ? 'EXIT' : 'REFUGE') + '</small>';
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
      youNumber: onMyFloor ? info.number : null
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
        return '<div class="plan__cell plan__cell--space">' + esc(sp) + '</div>';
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
    }

    return html;
  }

  /* ------------------------------------------------------------- the views */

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
      'Two taps, anonymous', { action: 'open-sheet', sheet: 'report' });

    html += intentTile('exit', 'accent', 'My exit',
      stair ? 'Stair ' + stair.letter + ' · ' + feet + ' ft' : 'Set your room', { href: '#exits' });

    html += intentTile('calendar', 'accent', 'What is on',
      upcomingEvents(1).length ? upcomingEvents(1)[0].time + ' today' : 'Nothing today', { href: '#events' });

    html += '</div>';

    /* ---- first-run guidance ---- */
    if (!s.tourSeen) {
      html += '<section class="tourcard">' +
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
    var next = upcomingEvents(1)[0];
    html += '<section><h2 class="h2">Tonight</h2><div class="card card--flush">';
    html += '' +
      '<a class="row row--link" href="#oncall">' + avatar(duty) +
        '<span class="grow">' +
          '<span class="row__title">' + esc(duty.name) + ' is on until ' +
            esc((cfg.shift || {}).end) + '</span>' +
          '<span class="row__sub">' + esc(duty.wing) + ' &middot; see the next five nights</span>' +
        '</span>' + icon('chevron', 16) +
      '</a>';
    if (next) {
      var nd = eventDate(next);
      html += '' +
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
    html += '</div></section>';

    if (s.raMode) {
      html += '' +
        '<button class="btn btn--block" type="button" data-action="open-sheet" data-sheet="raconsole" ' +
          'style="min-height:50px">' +
          '<span class="ratag">RA</span> Duty controls' +
        '</button>';
    }

    return {
      title: b.name,
      sub: room ? 'Room ' + esc(room) + (roomInfo(room) ? ' &middot; ' + esc(roomInfo(room).floor.wing || '') : '')
        : 'Tap Settings to set your room',
      html: html
    };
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

      html += '<button class="btn btn--block bigbtn" type="button" data-action="open-sheet" ' +
        'data-sheet="evacuate">Practise the walk-out</button>';

      html += '<h2 class="h2" style="margin-bottom:0">If an alarm sounds</h2>';
      html += residentRouteCard();
      html += '' +
        '<section class="card">' +
          '<p class="label">Muster point</p>' +
          '<div class="strongtext" style="font-size:14px">' + esc(b.musterPoint) + '</div>' +
          '<p class="small muted" style="margin:4px 0 0">' + esc(b.musterNote || '') + '</p>' +
        '</section>';
      html += refugeCard();
    }

    if (s.raMode) {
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
    var html = '';

    html += '' +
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

    html += '<button class="btn btn--block" type="button" data-action="open-sheet" data-sheet="help">' +
      icon('help', 18) + 'Not sure if this is a duty-phone problem?</button>';

    html += '<section><h2 class="h2">Next five nights</h2><div class="card card--flush">';
    for (var i = 0; i < 5; i++) {
      var d = addDays(t, i);
      var who = dutyStaffFor(d);
      var isTonight = i === 0;
      html += '' +
        '<div class="row"' + (isTonight ? ' style="background:var(--accent-bg)"' : '') + '>' +
          '<span class="none mono small" style="width:78px' +
            (isTonight ? ';color:var(--accent-ink)' : ';color:var(--fg-2)') + '">' +
            esc(fmtDayShort(d)) + '</span>' +
          '<span class="grow row__title"' + (isTonight ? ' style="font-weight:600"' : '') + '>' +
            esc(who.name) + '</span>' +
          '<span class="none small muted">' + esc(who.wing) + '</span>' +
        '</div>';
    }
    html += '</div>';
    if (con.gradAssistant) {
      html += '<p class="footnote">Graduate assistant on duty: ' + esc(con.gradAssistant.name) +
        ', ' + esc(con.gradAssistant.note) + '.</p>';
    }
    html += '</section>';

    if (s.raMode) {
      html += '<button class="btn btn--block" type="button" data-action="open-sheet" ' +
        'data-sheet="raconsole" style="min-height:50px"><span class="ratag">RA</span> Duty controls</button>';
    }

    html += '' +
      '<div class="notecard">' + icon('warn', 17) +
        '<span>Life-threatening emergency: call <strong>' + esc(con.emergency) +
        '</strong> first. ' + esc(con.policeName) + ' ' + esc(con.police) + '.</span>' +
      '</div>';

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
    var html = '';

    html += '<div class="seg" role="group" aria-label="Choose a floor">' +
      (cfg.floors || []).map(function (f) {
        return '<button class="seg__btn" type="button" data-action="pick-floor" data-floor="' +
          esc(f.id) + '" aria-pressed="' + (f.id === floor.id ? 'true' : 'false') + '">' +
          esc(f.label) + '</button>';
      }).join('') + '</div>';

    html += '' +
      '<section class="card">' +
        '<div class="sectionhead">' +
          '<h2 class="h2">' + esc(floor.name) + (floor.wing ? ' &mdash; ' + esc(floor.wing) : '') + '</h2>' +
          '<span class="mono small faint" style="letter-spacing:.06em">WEST &rarr; EAST</span>' +
        '</div>' +
        renderPlan(floor, { interactive: true, selected: ui.exitSel, routeStair: routeStair }) +
        planDetail(floor) +
      '</section>';

    html += '<p class="footnote">Tap any stair to draw the route from your room, or tap a room to ' +
      'make it yours.</p>';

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

    html += '<section><h2 class="h2">Exits from ' + esc(floor.wing || floor.name) + '</h2>' +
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
      html += '' +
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
    html += '</div></section>';

    html += '' +
      '<section class="card">' +
        '<div class="stack" style="gap:5px">' +
          '<div class="small muted">AED &mdash; ' + esc(b.aed) + '</div>' +
          '<div class="small muted">Extinguishers &mdash; ' + esc(b.extinguishers) + '</div>' +
          '<div class="small muted">Muster point &mdash; ' + esc(b.musterPoint) + '</div>' +
        '</div>' +
      '</section>';

    html += '<p class="footnote">This matches the printed plan posted beside each stairwell, ' +
      'revised ' + esc(b.planRevised) + '. If the two ever disagree, follow the printed plan.</p>';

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

  function viewStudy() {
    var cfg = C(), b = cfg.building || {};
    var states = allSpaceStates();
    var filter = ui.studyFilter;

    var shown = states.filter(function (x) {
      if (filter === 'quiet') return x.level && x.level.id === 'quiet' && !x.space.closed;
      if (filter === 'seats') return !x.space.closed && x.seatsOpen !== null && x.seatsOpen > 0;
      return true;
    });

    var html = '';

    html += '<div class="cluster">' +
      '<button class="btn btn--primary grow" type="button" data-action="open-sheet" data-sheet="findseat" ' +
        'style="min-height:50px">' + icon('seat', 18) + 'Find me a seat</button>' +
      '<button class="btn" type="button" data-action="open-sheet" data-sheet="report" ' +
        'style="min-height:50px">Report</button>' +
      '</div>';

    html += '<div class="chiprow" role="group" aria-label="Filter spaces">' +
      [['all', 'All ' + states.length], ['quiet', 'Quiet only'], ['seats', 'Seats open']]
        .map(function (f) {
          return '<button class="btn btn--sm" type="button" data-action="study-filter" data-filter="' +
            f[0] + '" aria-pressed="' + (filter === f[0] ? 'true' : 'false') + '">' + esc(f[1]) + '</button>';
        }).join('') + '</div>';

    if (!shown.length) {
      html += '<div class="card"><p class="empty">Nothing matches that filter right now.</p></div>';
    }

    html += '<div class="stack">';
    shown.forEach(function (x) {
      html += spaceCard(x, b);
    });
    html += '</div>';

    html += '<p class="footnote">Reports are anonymous and expire after ' + Store.reportTtlMinutes +
      ' minutes, because a stale report is worse than none.</p>';

    return {
      title: 'Study spaces',
      sub: 'Reported by residents &middot; quiet hours ' + esc(b.quietHours),
      html: html
    };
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
        (x.space.closed ? '' :
          '<div class="cluster" style="margin-top:10px">' +
            '<button class="btn btn--sm" type="button" data-action="open-sheet" data-sheet="report" ' +
              'data-space="' + esc(x.space.id) + '">I am here now</button>' +
          '</div>') +
      '</article>';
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
    (cfg.events || []).forEach(function (ev) {
      var d = eventDate(ev);
      if (d.getMonth() === month.getMonth() && d.getFullYear() === month.getFullYear()) {
        dotDays[d.getDate()] = true;
      }
    });

    var html = '';

    html += '<div class="spread">' +
      '<button class="btn btn--sm" type="button" data-action="month" data-delta="-1" ' +
        'aria-label="Previous month">' + icon('back', 15) + '</button>' +
      '<span class="grow" style="text-align:center;font-weight:600">' + esc(fmtMonth(month)) + '</span>' +
      '<button class="btn btn--sm" type="button" data-action="month" data-delta="1" ' +
        'aria-label="Next month">' + icon('chevron', 15) + '</button>' +
      '</div>';

    html += '<section class="card">';
    html += '<div class="cal__dows">' + ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
      .map(function (d) { return '<span class="cal__dow">' + d + '</span>'; }).join('') + '</div>';
    html += '<div class="cal__grid">';

    for (var i = 0; i < total; i++) {
      var dayNum = i - lead + 1;
      if (dayNum < 1 || dayNum > daysInMonth) {
        var other = new Date(month.getFullYear(), month.getMonth(), dayNum);
        html += '<span class="cal__cell cal__cell--muted">' + other.getDate() + '</span>';
        continue;
      }
      var cellDate = new Date(month.getFullYear(), month.getMonth(), dayNum);
      var isToday = sameDay(cellDate, today());
      var isSel = sameDay(cellDate, ui.selected);
      var cls = 'cal__cell' + (isSel ? ' cal__cell--sel' : (isToday ? ' cal__cell--today' : ''));
      html += '<button class="' + cls + '" type="button" data-action="pick-day" data-date="' +
        isoDate(cellDate) + '" aria-pressed="' + (isSel ? 'true' : 'false') + '">' +
        '<span>' + dayNum + '</span>' +
        '<i class="' + (dotDays[dayNum] ? '' : 'is-hidden') + '"></i></button>';
    }
    html += '</div></section>';

    var dayEvents = eventsOn(ui.selected);
    html += '<section><h2 class="h2">' + esc(fmtDayLong(ui.selected)) +
      (sameDay(ui.selected, today()) ? ' &middot; today' : '') + '</h2>';

    if (!dayEvents.length) {
      html += '<div class="card"><p class="empty">Nothing scheduled this day.</p></div>';
    } else {
      html += '<div class="stack">';
      dayEvents.forEach(function (ev) {
        var host = staffById(ev.hostId);
        var going = Store.isGoing(ev.id);
        var count = (ev.going || 0) + (going ? 1 : 0);
        html += '' +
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
                '<span>' + esc(host.name) + ' &middot; ' + esc(host.wing) + '</span></div>' +
              '<div class="cluster" style="margin-top:10px">' +
                '<button class="rsvp" type="button" data-action="rsvp" data-event="' + esc(ev.id) + '" ' +
                  'aria-pressed="' + (going ? 'true' : 'false') + '">' +
                  (going ? icon('check', 15) + 'Going' : 'I am going') +
                  '<span class="rsvp__count">' + count + '</span>' +
                '</button>' +
              '</div>' +
            '</div>' +
          '</article>';
      });
      html += '</div>';
    }
    html += '</section>';

    var next = upcomingEvents(4).filter(function (ev) { return !sameDay(eventDate(ev), ui.selected); });
    if (next.length) {
      html += '<section><h2 class="h2">Coming up</h2><div class="card card--flush">';
      next.slice(0, 3).forEach(function (ev) {
        var d = eventDate(ev);
        html += '' +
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
      html += '</div></section>';
    }

    return {
      title: fmtMonth(month),
      sub: esc((C().building || {}).name) + ' &middot; ' + (C().events || []).length + ' RA events',
      html: html
    };
  }

  /* ---- settings -------------------------------------------------------- */

  function viewSettings() {
    var s = Store.get(), cfg = C();
    var theme = currentTheme();
    var room = myRoom();
    var html = '';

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

    html += '' +
      '<section class="card">' +
        '<div class="switchrow" style="padding-top:0">' +
          '<span class="switchrow__text">' +
            '<span class="switchrow__title">RA mode</span>' +
            '<span class="switchrow__sub">Shows the duty controls: set your status, post and clear ' +
              'alerts. In a real deployment this comes from your staff login, not a switch.</span>' +
          '</span>' +
          '<button class="switch" type="button" role="switch" data-action="toggle-ra" ' +
            'aria-checked="' + (s.raMode ? 'true' : 'false') + '" aria-label="RA mode"></button>' +
        '</div>' +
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
          'Screen&rdquo;. On Android, tap the menu then &ldquo;Install app&rdquo;. It then opens ' +
          'full screen and the exit information works without a signal.</p>' +
      '</section>';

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
          '<p class="small muted" style="margin:0">RA mode adds the duty controls. You can change ' +
            'this later in Settings.</p>' +
          '<div class="optionlist">' +
            '<button class="option" type="button" data-action="setup-role" data-ra="0">' +
              '<span class="option__text">No, I live here' +
                '<span class="option__sub">The resident view</span></span>' +
              icon('chevron', 16) + '</button>' +
            '<button class="option" type="button" data-action="setup-role" data-ra="1">' +
              '<span class="option__text">Yes, I am on the staff' +
                '<span class="option__sub">Adds status, alerts and the duty console</span></span>' +
              icon('chevron', 16) + '</button>' +
          '</div>'
      };
    }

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
          '</div>'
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

    var body = '' +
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

    return { title: s.alert ? 'Get out now' : 'Walk-out practice', body: body };
  }

  function sheetRaConsole() {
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

    body += '' +
      '<div class="divider"></div>' +
      '<p class="label" style="margin:0">Right now</p>' +
      '<ul class="donelist">' +
        '<li>' + icon('check', 15) + '<span>' + live + ' live study-space ' +
          (live === 1 ? 'report' : 'reports') + '</span></li>' +
        '<li>' + icon('check', 15) + '<span>On duty: ' + esc(duty.name) + '</span></li>' +
      '</ul>' +
      '<p class="footnote" style="margin:0">A muster-point roster needs a backend: this browser can ' +
        'only see its own check-in.</p>';

    return { title: 'Duty controls', body: body };
  }

  var SHEETS = {
    setup: sheetSetup,
    help: sheetHelp,
    report: sheetReport,
    findseat: sheetFindSeat,
    evacuate: sheetEvacuate,
    raconsole: sheetRaConsole
  };

  /* ----------------------------------------------------------- the router */

  var ui = {
    exitFloor: null,
    exitSel: null,
    month: null,
    selected: null,
    studyFilter: 'all',
    sheet: null,
    draft: null,
    lastFocus: null
  };

  var ROUTES = {
    now: { render: viewHome, tab: 'now' },
    alert: { render: viewAlert, tab: 'now' },
    oncall: { render: viewOnCall, tab: 'oncall' },
    exits: { render: viewExits, tab: 'exits' },
    study: { render: viewStudy, tab: 'study' },
    events: { render: viewEvents, tab: 'events' },
    settings: { render: viewSettings, tab: null }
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
  }

  function render(opts) {
    var name = routeName();
    var out = ROUTES[name].render();

    byId('appbar-title').innerHTML = out.title;
    byId('appbar-sub').innerHTML = out.sub || '';
    byId('view').innerHTML = out.html;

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

  /* ---- sheet plumbing --------------------------------------------------- */

  function openSheet(name, params) {
    ui.lastFocus = document.activeElement;
    ui.sheet = { name: name, params: params || {}, step: 0 };
    if (name === 'report' && params && params.space) {
      ui.draft = { spaceId: params.space };
      ui.sheet.step = 1;
    } else if (name === 'report') {
      ui.draft = {};
    } else if (name === 'setup') {
      ui.draft = null;
    }
    try { history.pushState({ dlSheet: name }, ''); } catch (e) { /* ignore */ }
    render();
    focusSheet();
  }

  function closeSheet(viaHistory) {
    if (!ui.sheet) return;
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
      Store.setRaMode(d('ra') === '1');
      Store.setProfile({ onboarded: true });
      setStep(2);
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
      Store.toggleRsvp(d('event'));
      render();
      toast(Store.isGoing(d('event')) ? 'You are going' : 'Taken off the list');
      return;
    }

    /* settings and misc */
    if (action === 'set-status') {
      Store.setStatus(d('state'));
      render();
      toast('Status updated');
      return;
    }
    if (action === 'toggle-ra') {
      Store.setRaMode(!Store.get().raMode);
      render();
      toast(Store.get().raMode ? 'RA mode on' : 'RA mode off');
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
