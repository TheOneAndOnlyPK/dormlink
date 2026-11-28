# DormLink

A residence hall app that puts the things you need in an emergency one tap away: who the
RA on duty is and whether they are in the building, which stairwell is nearest your room,
what is happening right now, and which study spaces are quiet.

**Live demo: https://theoneandonlypk.github.io/dormlink/**

It is a website, not an app store app. One URL, works on any phone a resident already
owns, installs to the home screen, and an alert can be corrected in seconds rather than
waiting on a review queue.

> **This is a prototype.** Every name, room number and phone number below is invented, and
> all state lives in one browser. Read [Before you deploy this](#before-you-deploy-this)
> before putting it in front of residents.

---

## Screens

| Screen | What it answers |
|---|---|
| **Now** | Can I get help right now? RA status with where they are and how fresh that is, the duty phone, alert state, study spaces at a glance. |
| **Alerts** | What is happening, and what do I do? With no alert it shows your standing exit route and muster point. With one active it takes over the screen. |
| **On call** | Who is on tonight and the next five nights, plus the one duty phone number that always reaches them. |
| **Exits** | A floor plan per floor with your room marked, the exit stairs, the area of refuge, and distances from your door. |
| **Study** | Resident-reported noise and seats, with one-tap reporting. Reports expire after 45 minutes. |
| **Events** | A month grid of RA events, with the hosting RA named. |

## Three decisions worth knowing about

**The RA status says *where*, not just *whether*.** "In the building — second-floor lounge,
4 min ago" tells a resident something that "Available" does not. There are four states, and
the age of the last update is always shown, because a stale green dot is worse than no dot.

**Alerts are templated, not free text.** An RA picks a template (fire alarm, drill, shelter
in place, utility outage) and the app attaches the exit route, muster point and refuge
instructions automatically. An RA typing "alarm going off, head outside" under stress is
how people end up in the wrong stairwell.

**Reports expire.** A noise report from an hour ago is misinformation. Each one dies after
45 minutes and the age and report count are always on screen, so you can judge it yourself.

## Two roles, one app

Residents read. RA staff write. Turn on **RA mode** in Settings to see the staff controls:
setting your duty status, posting and updating an alert, and posting the all-clear. They
appear inline on the screens residents already use rather than in a separate admin app, so
a duty RA can change status in two taps.

In a real deployment RA mode comes from a staff login, not a switch anyone can flip.

---

## Running it

No build step, no dependencies, no server required.

```bash
git clone https://github.com/TheOneAndOnlyPK/dormlink.git
```

Then open `index.html` in a browser. For the service worker and install prompt to work you
need it served over `http://` rather than `file://`:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Making it your building

Everything is in **`data.js`**. It is the only file you need to touch, and it is commented
throughout. Replace:

- `building` — name, muster point, quiet hours, AED and extinguisher locations
- `resident` — room, floor, nearest stair and the distances to each exit
- `contacts` — the duty phone, your university police number
- `stairs` — one entry per stairwell, with which is an exit and which holds the refuge
- `floors` — room ranges per floor, or named spaces for floors without bedrooms
- `staff` and `rotation` — your RAs and the duty rotation
- `studySpaces` — the rooms people actually study in, with seat counts
- `events` — use real `date` values like `"2026-11-28"` instead of `dayOffset`

Dates in the demo are written as offsets from today so the prototype never looks stale.
The app accepts either form.

## How it is built

```
index.html     app shell: header, view container, tab bar
app.css        design tokens, then components; light and dark
data.js        ALL building content — the file you edit
store.js       live state in localStorage, with report expiry
app.js         routing and the six screens
sw.js          offline cache for the app shell
icons/         app icons, generated from icon.svg
```

Plain HTML, CSS and JavaScript with no framework and no build step, so it can be hosted
on anything and read by anyone who picks it up next. Routes are hash fragments
(`#now`, `#exits`). Fonts come from Google Fonts with real fallback stacks, so the app
still renders correctly offline.

Accessibility: real buttons and links throughout, a skip link, visible focus rings,
44px touch targets, `aria-live` on the alert banner, and `prefers-reduced-motion` honoured.

---

## Before you deploy this

Two things need resolving before residents rely on it, and neither is a coding problem.

**1. Match the posted evacuation plan exactly.** The exits, refuge areas and muster point
in `data.js` are invented. Your hall's real plans are posted beside each stairwell. An app
that contradicts the posted plan is more dangerous than no app at all. Get the plans from
your housing or fire safety office and have someone there check what you enter.

**2. Ask residence life whether an app may post alarm status at all.** Many universities
require emergency notifications to route through one official system. If yours does, this
app should *mirror* that feed rather than originate alerts, and the RA alert composer
becomes a read-only display. Worth asking before building further.

## What to build next

The prototype stops short of being multi-user. In rough order:

1. **A backend.** State is in `localStorage`, so two phones cannot see each other's
   reports. This is the big one. Any small hosted database works.
2. **Accounts and roles.** Residents see their own room's exit route; RA mode comes from a
   staff login.
3. **Push notifications.** Installed web apps support push on Android and on iOS 16.4+.
   An alert should reach a sleeping phone.
4. **Per-room exit data.** Right now one room's distances are hardcoded. A real deployment
   stores the nearest stair and distance for every room.
5. **Report trust.** Rate limiting and some weighting, so one person cannot mark every
   space "loud".
6. **Real floor plans.** The schematic is built from room ranges. Tracing the actual plans
   would be better.

## License

MIT — see [LICENSE](LICENSE).
