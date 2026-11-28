/* ============================================================================
   DormLink — screens and routing
   ----------------------------------------------------------------------------
   Plain scripts, no build step and no framework, so the app runs by opening
   index.html and can be hosted anywhere that serves static files.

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

  function eventDate(ev) {
    return ev.date ? parseDate(ev.date) : addDays(today(), ev.dayOffset || 0);
  }

  function eventsOn(date) {
    return (C().events || [])
      .filter(function (ev) { return sameDay(eventDate(ev), date); })
      .sort(function (a, b) { return minutesOfDay(a.time) - minutesOfDay(b.time); });
  }

  function minutesOfDay(t) {
    var m = /^(\d+):(\d+)\s*(AM|PM)$/i.exec(String(t || '').trim());
    if (!m) return 0;
    var h = Number(m[1]) % 12;
    if (/PM/i.test(m[3])) h += 12;
    return h * 60 + Number(m[2]);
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

  /* ---- study space state ----------------------------------------------- */

  function spaceState(space) {
    var reports = Store.reportsFor(space.id);
    var latest = reports.length ? reports[0] : null;
    var level = latest ? noiseLevel(latest.noise) : null;
    return {
      space: space,
      reports: reports,
      latest: latest,
      level: level,
      seatsOpen: latest && typeof latest.seatsOpen === 'number' ? latest.seatsOpen : null
    };
  }

  function allSpaceStates() {
    return (C().studySpaces || []).map(spaceState);
  }

  /* ------------------------------------------------------------ fragments */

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

  function chevron() {
    return '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" ' +
      'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ' +
      'style="color:var(--fg-2)"><path d="M7.5 4.5 13 10l-5.5 5.5"/></svg>';
  }

  function warnIcon(color) {
    return '<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="' + color + '" ' +
      'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M10 3.2 17.2 16H2.8L10 3.2Z"/><path d="M10 8.2v3.1M10 13.6h.01"/></svg>';
  }

  /* ---- the standing evacuation facts, shown on several screens ---------- */

  function residentRouteCard() {
    var cfg = C(), r = cfg.resident || {}, b = cfg.building || {};
    var stair = null;
    (cfg.stairs || []).forEach(function (s) { if (s.letter === r.nearestStair) stair = s; });
    var feet = (r.exitDistanceFeet || {})[r.nearestStair];

    return '' +
      '<section class="route">' +
        '<p class="label">Your route from ' + esc(r.room) + '</p>' +
        '<div class="route__head">Stair ' + esc(r.nearestStair) +
          (feet ? ' &mdash; ' + esc(r.directions).toLowerCase() + ', ' + feet + ' ft' : '') + '</div>' +
        '<p class="small muted" style="margin:5px 0 0">' +
          (stair ? 'Lets out into the ' + esc(stair.exitsTo) + '. ' : '') +
          'Then go to ' + esc(b.musterPoint) + '.' +
        '</p>' +
        '<div class="warnbox">' + warnIcon('currentColor') + '<span>Do not use the elevators</span></div>' +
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
          esc(refuge.refuge || '') + ') and call ' +
          esc((cfg.contacts || {}).emergency) + ' or the duty phone. Say your floor, your room ' +
          'and that you are in the refuge area.</p>' +
      '</section>';
  }

  /* ------------------------------------------------------------- the views */

  function viewNow() {
    var s = Store.get(), cfg = C(), b = cfg.building || {}, con = cfg.contacts || {};
    var duty = dutyStaffFor(today());
    var st = statusState(s.status.state);
    var html = '';

    if (s.alert) {
      html += '' +
        '<a class="card" href="#alert" style="display:block;text-decoration:none;color:inherit;' +
          'border-color:var(--crit)">' +
          '<p class="label" style="color:var(--crit)">Active now</p>' +
          '<div class="spread">' +
            '<div class="grow">' +
              '<div class="name">' + esc(s.alert.headline) + '</div>' +
              '<div class="small muted" style="margin-top:3px">' +
                esc(s.alert.instruction || '') + '</div>' +
            '</div>' + chevron() +
          '</div>' +
        '</a>';
    } else {
      var drill = lastDrillText();
      html += '' +
        '<a class="card row--link" href="#alert" style="display:flex;align-items:center;gap:11px;' +
          'min-height:56px;padding:11px 14px">' +
          '<span class="dot" style="color:var(--good)"></span>' +
          '<span class="grow">' +
            '<span class="row__title">No active alerts</span>' +
            '<span class="row__sub">Fire panel normal' + (drill ? ' &middot; last drill ' + esc(drill) : '') + '</span>' +
          '</span>' + chevron() +
        '</a>';
    }

    /* the RA on duty */
    html += '' +
      '<section class="card">' +
        '<p class="label">RA on duty</p>' +
        '<div class="spread">' + avatar(duty) +
          '<div class="grow">' +
            '<div class="name">' + esc(duty.name) + '</div>' +
            '<div class="small muted" style="margin-top:1px">' + esc(duty.wing) +
              ' &middot; shift ' + esc((cfg.shift || {}).start) + ' to ' + esc((cfg.shift || {}).end) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="statusbox ' + toneClass('statusbox', st.tone) + '" style="margin-top:12px">' +
          '<span class="dot"></span>' +
          '<span class="statusbox__text">' + esc(st.label) + '</span>' +
          '<span class="statusbox__when">' + esc(relTime(s.status.at)) + '</span>' +
        '</div>' +
        (s.status.note ? '<p class="footnote">' + esc(s.status.note) + '</p>' : '') +
        '<div class="divider"></div>' +
        callRow('Duty phone', con.dutyPhone,
          '<a class="btn" href="sms:' + digits(con.dutyPhone) + '">Text</a>') +
      '</section>';

    /* quick actions */
    html += '' +
      '<div class="tiles">' +
        '<a class="tile" href="#exits">' +
          '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" ' +
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="M11.5 3H5.5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V7"/>' +
            '<path d="M8 10.5h5M11 8l2.5 2.5L11 13"/></svg>' +
          '<span>Nearest exit</span></a>' +
        '<a class="tile" href="#study">' +
          '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" ' +
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="M3 4.5h4.5A2.5 2.5 0 0 1 10 7v9.5a2 2 0 0 0-2-1.5H3V4.5Z"/>' +
            '<path d="M17 4.5h-4.5A2.5 2.5 0 0 0 10 7v9.5a2 2 0 0 1 2-1.5h5V4.5Z"/></svg>' +
          '<span>Study spaces</span></a>' +
        '<a class="tile" href="#oncall">' +
          '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" ' +
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="M5.2 3.5h2.6l1.3 3.6-2 1.4a9.4 9.4 0 0 0 4.4 4.4l1.4-2 3.6 1.3v2.6a1.2 1.2 0 0 1-1.3 ' +
            '1.2A13.2 13.2 0 0 1 4 4.8 1.2 1.2 0 0 1 5.2 3.5Z"/></svg>' +
          '<span>Who is on call</span></a>' +
      '</div>';

    /* study spaces, freshest reports first */
    var states = allSpaceStates()
      .filter(function (x) { return x.latest; })
      .sort(function (a, b) { return b.latest.at - a.latest.at; })
      .slice(0, 2);

    if (states.length) {
      html += '<section><div class="sectionhead">' +
        '<h2 class="h2">Study spaces right now</h2>' +
        '<a class="small strongtext" href="#study">All ' + (cfg.studySpaces || []).length + '</a>' +
        '</div><div class="card card--flush">';
      states.forEach(function (x) {
        html += '' +
          '<div class="row">' +
            '<span class="grow">' +
              '<span class="row__title">' + esc(x.space.name) + '</span>' +
              '<span class="row__sub mono">' + esc(seatsText(x)) + ' &middot; ' +
                x.reports.length + (x.reports.length === 1 ? ' report' : ' reports') + ' &middot; ' +
                esc(relTime(x.latest.at)) + '</span>' +
            '</span>' +
            '<span class="pill ' + toneClass('pill', x.level && x.level.tone) + '">' +
              esc(x.level ? x.level.label : 'Unknown') + '</span>' +
          '</div>';
      });
      html += '</div></section>';
    }

    /* next event */
    var next = upcomingEvents(1)[0];
    if (next) {
      var nd = eventDate(next);
      html += '' +
        '<section><h2 class="h2">Coming up</h2>' +
        '<a class="card row--link" href="#events" style="display:flex;align-items:center;gap:12px;padding:11px 14px">' +
          '<span class="none mono" style="width:42px;text-align:center">' +
            '<span class="small faint" style="display:block;letter-spacing:.08em">' +
              esc(MON_SHORT[nd.getMonth()].toUpperCase()) + '</span>' +
            '<span style="display:block;font-size:18px;line-height:1.1">' + nd.getDate() + '</span>' +
          '</span>' +
          '<span class="grow">' +
            '<span class="row__title">' + esc(next.title) + '</span>' +
            '<span class="row__sub">' + esc(next.time) + ' &middot; ' + esc(next.where) +
              ' &middot; ' + esc(staffById(next.hostId).name.split(' ')[0]) + '</span>' +
          '</span>' + chevron() +
        '</a></section>';
    }

    if (s.raMode) {
      html += '' +
        '<section class="card card--ra">' +
          '<div class="spread" style="gap:7px;margin-bottom:10px">' +
            '<span class="ratag">RA view</span>' +
            '<span class="small strongtext">Duty controls</span>' +
          '</div>' +
          '<div class="cluster">' +
            '<a class="btn" href="#oncall">Set your status</a>' +
            '<a class="btn' + (s.alert ? ' btn--danger' : '') + '" href="#alert">' +
              (s.alert ? 'Manage the alert' : 'Post an alert') + '</a>' +
          '</div>' +
        '</section>';
    }

    return { title: b.name, sub: 'Room ' + (cfg.resident || {}).room + ' &middot; ' + (cfg.resident || {}).wing, html: html };
  }

  function seatsText(x) {
    if (x.space.closed) return 'Closed';
    if (x.seatsOpen === null) return 'No recent report';
    if (x.seatsOpen === 0) return 'Full';
    return x.seatsOpen + ' of ' + x.space.seats + ' seats open';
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

      html += '' +
        '<section class="card">' +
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

    if (s.raMode) html += alertComposer(s);

    return { title: s.alert ? 'Alert' : 'Alerts', sub: esc(b.name) + ' &middot; ' + esc(b.firePanelZone || ''), html: html };
  }

  function alertComposer(s) {
    var cfg = C();
    if (s.alert) {
      return '' +
        '<section class="card card--ra">' +
          '<div class="spread" style="gap:7px;margin-bottom:10px">' +
            '<span class="ratag">RA view</span>' +
            '<span class="small strongtext">Manage this alert</span>' +
          '</div>' +
          '<form id="update-form" class="stack">' +
            '<div class="field">' +
              '<label for="update-text">Add an update residents will see</label>' +
              '<input class="input" id="update-text" type="text" ' +
                'placeholder="3 East and 4 East sweep clear" maxlength="140" required>' +
            '</div>' +
            '<button class="btn btn--primary btn--block" type="submit">Post update</button>' +
          '</form>' +
          '<div class="divider"></div>' +
          '<button class="btn btn--danger btn--block" type="button" id="allclear-btn">Post all clear</button>' +
          '<p class="footnote">Only post the all-clear once ' +
            esc((cfg.contacts || {}).policeName) + ' has given it.</p>' +
        '</section>';
    }

    var opts = (cfg.alertTemplates || []).map(function (t) {
      return '<option value="' + esc(t.id) + '">' + esc(t.label) + '</option>';
    }).join('');

    return '' +
      '<section class="card card--ra">' +
        '<div class="spread" style="gap:7px;margin-bottom:10px">' +
          '<span class="ratag">RA view</span>' +
          '<span class="small strongtext">Post an alert</span>' +
        '</div>' +
        '<form id="alert-form" class="stack">' +
          '<div class="field">' +
            '<label for="alert-template">What is happening</label>' +
            '<select class="select" id="alert-template">' + opts + '</select>' +
          '</div>' +
          '<div class="field">' +
            '<label for="alert-location">Where (required)</label>' +
            '<input class="input" id="alert-location" type="text" ' +
              'placeholder="Zone 2 &middot; 3rd floor east" maxlength="80" required>' +
          '</div>' +
          '<div class="field">' +
            '<label for="alert-detail">Anything residents need to know (optional)</label>' +
            '<textarea class="textarea" id="alert-detail" maxlength="240" ' +
              'placeholder="Stair B is blocked, use Stair C"></textarea>' +
          '</div>' +
          '<button class="btn btn--danger btn--block" type="submit">Post to everyone in the building</button>' +
        '</form>' +
        '<p class="footnote">The exit route, muster point and refuge instructions are added ' +
          'automatically, so an alert can never go out without them.</p>' +
      '</section>';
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
        callRow('Duty phone', con.dutyPhone) +
        '<p class="footnote">' + esc(con.dutyPhoneNote || '') + '.</p>' +
      '</section>';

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
      var opts = (cfg.statusStates || []).map(function (o) {
        var on = o.id === s.status.state;
        return '<button class="statusopt" type="button" data-action="set-status" data-state="' +
          esc(o.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
          esc(o.raLabel) + (on ? ' &#10003;' : '') + '</button>';
      }).join('');

      html += '' +
        '<section class="card card--ra">' +
          '<div class="spread" style="gap:7px;margin-bottom:10px">' +
            '<span class="ratag">RA view</span>' +
            '<span class="small strongtext">Set your status</span>' +
          '</div>' +
          '<div class="statusgrid" role="group" aria-label="Your availability">' + opts + '</div>' +
          '<form id="note-form" style="margin-top:11px">' +
            '<div class="field">' +
              '<label for="status-note">Where you are (optional, residents see this)</label>' +
              '<input class="input" id="status-note" type="text" maxlength="90" value="' +
                esc(s.status.note) + '" placeholder="Second-floor lounge">' +
            '</div>' +
            '<button class="btn btn--block" type="submit" style="margin-top:7px">Save note</button>' +
          '</form>' +
          '<p class="footnote">Residents see this on their home screen. In a real deployment it ' +
            'resets to &ldquo;Out of the building&rdquo; when your shift ends at ' +
            esc((cfg.shift || {}).end) + '.</p>' +
        '</section>';
    }

    html += '' +
      '<div class="notecard">' + warnIcon('currentColor') +
        '<span>Life-threatening emergency: call <strong>' + esc(con.emergency) +
        '</strong> first. ' + esc(con.policeName) + ' ' + esc(con.police) + '.</span>' +
      '</div>';

    return { title: 'On call', sub: esc((cfg.building || {}).name) + ' &middot; ' +
      esc(fmtDayShort(t)) + ' to ' + esc(fmtDayShort(addDays(t, 4))), html: html };
  }

  /* ---- exits ----------------------------------------------------------- */

  var ui = {
    exitFloor: null,
    month: null,
    selected: null,
    studyFilter: 'all',
    reportSpace: null
  };

  function roomNumbers(floor, side) {
    var range = (floor.roomRange || {})[side];
    if (!range) return [];
    var out = [];
    for (var n = range[0]; n <= range[1]; n++) out.push(floor.id + String(n));
    return out;
  }

  function planCell(labelHtml, isYou, isSpace) {
    return '<div class="plan__cell' + (isYou ? ' plan__cell--you' : '') +
      (isSpace ? ' plan__cell--space' : '') + '">' + labelHtml + '</div>';
  }

  function stairCell(stair, isNearest) {
    var isExit = stair.kind === 'exit';
    return '' +
      '<div class="plan__stair ' + (isExit ? 'plan__stair--exit' : 'plan__stair--refuge') +
        (isNearest ? ' plan__stair--nearest' : '') + '">' +
        '<b>' + esc(stair.letter) + '</b>' +
        '<small>' + (isExit ? 'EXIT' : 'REFUGE') + '</small>' +
      '</div>';
  }

  function renderPlan(floor) {
    var cfg = C(), r = cfg.resident || {};
    var stairs = cfg.stairs || [];
    var onResidentFloor = floor.id === r.floorId;
    var myRoomNumber = String(r.room || '').replace(/[^\d]/g, '');

    function side(name) {
      return stairs.filter(function (s) { return s.side === name; });
    }

    function rowFor(sideName) {
      var nums = roomNumbers(floor, sideName);
      if (!nums.length) return '';
      return '<div class="plan__row">' + nums.map(function (n) {
        var isYou = onResidentFloor && n === myRoomNumber;
        return planCell(
          '<span>' + esc(n) + '</span>' + (isYou ? '<span class="plan__you">YOU</span>' : ''),
          isYou, false);
      }).join('') + '</div>';
    }

    var html = '<div class="plan">';

    if (floor.roomRange) {
      html += rowFor('north');
    } else if (floor.spaces) {
      html += '<div class="plan__row">' + floor.spaces.map(function (sp) {
        return planCell(esc(sp), false, true);
      }).join('') + '</div>';
    }

    html += '<div class="plan__row">';
    side('west').forEach(function (s) { html += stairCell(s, onResidentFloor && s.letter === r.nearestStair); });
    html += '<div class="plan__corridor">corridor</div>';
    side('center').forEach(function (s) { html += stairCell(s, onResidentFloor && s.letter === r.nearestStair); });
    html += '<div class="plan__corridor">corridor</div>';
    side('east').forEach(function (s) { html += stairCell(s, onResidentFloor && s.letter === r.nearestStair); });
    html += '</div>';

    if (floor.roomRange) html += rowFor('south');

    html += '</div>';

    html += '' +
      '<div class="legend">' +
        '<span><i class="is-exit"></i>Exit stair</span>' +
        '<span><i></i>Area of refuge</span>' +
        (onResidentFloor ? '<span><i class="is-you"></i>Your room</span>' : '') +
      '</div>';

    return html;
  }

  function viewExits() {
    var cfg = C(), r = cfg.resident || {}, b = cfg.building || {};
    if (!ui.exitFloor) ui.exitFloor = r.floorId;
    var floor = floorById(ui.exitFloor);
    var onResidentFloor = floor.id === r.floorId;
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
        renderPlan(floor) +
      '</section>';

    /* exits, nearest first on the resident's own floor */
    var stairs = (cfg.stairs || []).slice();
    var dist = r.exitDistanceFeet || {};
    if (onResidentFloor) {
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
      var feet = onResidentFloor ? dist[st.letter] : null;

      var title = 'Stair ' + esc(st.letter) + ' &mdash; ' +
        (isExit ? 'exit to the ' + esc(st.exitsTo) : 'area of refuge');

      var sub = '';
      if (onResidentFloor && st.letter === r.nearestStair) {
        sub = 'Nearest to ' + esc(r.room) + ' &middot; ' + esc(String(r.directions).toLowerCase());
      } else if (!isExit) {
        sub = esc(st.refuge || '');
      }

      html += '' +
        '<div class="row">' +
          '<span class="stairbadge' + (isExit ? ' stairbadge--exit' : '') + '">' + esc(st.letter) + '</span>' +
          '<span class="grow">' +
            '<span class="row__title">' + title + '</span>' +
            (sub ? '<span class="row__sub">' + sub + '</span>' : '') +
          '</span>' +
          (feet ? '<span class="none mono small muted">' + feet + ' ft</span>' : '') +
        '</div>';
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

    return { title: 'Exits', sub: esc(b.name) + ' &middot; plan revised ' + esc(b.planRevised), html: html };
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
      var pct = x.space.closed || x.seatsOpen === null ? null :
        Math.round(((x.space.seats - x.seatsOpen) / x.space.seats) * 100);
      var tone = x.space.closed ? 'muted' : (x.level ? x.level.tone : 'muted');
      var pillLabel = x.space.closed ? 'Closed' : (x.level ? x.level.label : 'No report');

      html += '' +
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
              (cfg.noiseLevels || []).map(function (n) {
                return '<button class="btn btn--sm" type="button" data-action="report" ' +
                  'data-space="' + esc(x.space.id) + '" data-noise="' + esc(n.id) + '">' +
                  esc(n.label) + '</button>';
              }).join('') +
            '</div>') +
        '</article>';
    });
    html += '</div>';

    html += '<p class="footnote">Tap a level to report what you see. Reports are anonymous and ' +
      'expire after ' + Store.reportTtlMinutes + ' minutes, because a stale report is worse than none.</p>';

    return { title: 'Study spaces', sub: 'Reported by residents &middot; quiet hours ' +
      esc(b.quietHours), html: html };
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
              '<span class="row__sub">' + esc(ev.time) + ' &middot; ' + esc(ev.where) +
                ' &middot; ' + esc(staffById(ev.hostId).name.split(' ')[0]) + '</span>' +
            '</span>' +
          '</button>';
      });
      html += '</div></section>';
    }

    return {
      title: fmtMonth(month),
      sub: esc((C().building || {}).name) + ' &middot; ' + (C().events || []).length + ' RA events',
      html: html,
      nav: true
    };
  }

  /* ---- settings -------------------------------------------------------- */

  function viewSettings() {
    var s = Store.get(), cfg = C();
    var theme = currentTheme();
    var html = '';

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
        '<button class="btn btn--block" type="button" data-action="reset">Reset the demo data</button>' +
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

  /* ------------------------------------------------------------ the theme */

  function currentTheme() {
    try { return window.localStorage.getItem(THEME_KEY) || 'auto'; } catch (e) { return 'auto'; }
  }

  function applyTheme(t) {
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    try { window.localStorage.setItem(THEME_KEY, t); } catch (e) { /* ignore */ }
  }

  /* ----------------------------------------------------------- the router */

  var ROUTES = {
    now: { render: viewNow, tab: 'now' },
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

  function renderBanner() {
    var slot = byId('bannerslot');
    var s = Store.get();
    if (!s.alert || routeName() === 'alert') { slot.innerHTML = ''; return; }
    slot.innerHTML = '' +
      '<a class="banner" href="#alert">' +
        warnIcon('#fff') +
        '<span class="grow">' + esc(s.alert.headline) + '</span>' +
        '<span class="banner__when">' + esc(elapsed(s.alert.at)) + '</span>' +
      '</a>';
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
    bindView();

    if (opts && opts.focus) {
      byId('view').focus();
      window.scrollTo(0, 0);
    }
  }

  /* ---- per-view wiring ------------------------------------------------- */

  function bindView() {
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
        render();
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
        render();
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
  }

  /* ---- delegated actions ---------------------------------------------- */

  function onAction(action, el) {
    if (action === 'pick-floor') { ui.exitFloor = el.getAttribute('data-floor'); render(); return; }

    if (action === 'study-filter') { ui.studyFilter = el.getAttribute('data-filter'); render(); return; }

    if (action === 'report') {
      var spaceId = el.getAttribute('data-space');
      var noise = el.getAttribute('data-noise');
      var prev = Store.latestFor(spaceId);
      Store.addReport(spaceId, noise, prev ? prev.seatsOpen : null);
      render();
      toast('Thanks &mdash; reported ' + (noiseLevel(noise) || {}).label);
      return;
    }

    if (action === 'pick-day') {
      ui.selected = parseDate(el.getAttribute('data-date'));
      ui.month = new Date(ui.selected.getFullYear(), ui.selected.getMonth(), 1);
      if (routeName() !== 'events') { window.location.hash = '#events'; return; }
      render();
      return;
    }

    if (action === 'set-status') {
      Store.setStatus(el.getAttribute('data-state'), Store.get().status.note);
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

    if (action === 'set-theme') { applyTheme(el.getAttribute('data-theme')); render(); return; }

    if (action === 'reset') {
      Store.reset();
      ui.studyFilter = 'all';
      render();
      toast('Demo data reset');
      return;
    }
  }

  /* ---- toast ----------------------------------------------------------- */

  var toastTimer = null;
  function toast(msg) {
    var existing = document.querySelector('.toast');
    if (existing) existing.parentNode.removeChild(existing);
    var node = document.createElement('div');
    node.className = 'toast';
    node.setAttribute('role', 'status');
    node.innerHTML = msg;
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
      e.preventDefault();
      onAction(el.getAttribute('data-action'), el);
    });

    window.addEventListener('hashchange', function () { render({ focus: true }); });

    render();

    /* Relative times and the elapsed clock stay honest without a reload. */
    window.setInterval(function () {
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
