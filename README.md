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

## It is built around tasks, not pages

Tabs hold reference material. Anything you actually *do* runs as a flow in a
sheet over the top, with its own steps and an end state.

| Flow | What happens |
|---|---|
| **Set up** | Opens on first run. Pick your room from a floor plan grid, say whether you are staff. Every exit, distance and direction in the app is then computed from that room. |
| **Get help** | You do not have to decide whether something is a 911 problem. Pick the closest of eight situations and it routes you to 911, University Police, the crisis line or the duty phone, with a big call button and a line telling you what to say. |
| **Walk me out** | Six steps from your door to the muster point, with a progress bar, the floor plan drawn at the stairwell step, and a check-in at the end. Works as a practice run when no alarm is sounding. |
| **Report a space** | Three noise buttons and a seat slider, then a confirmation showing the card you just changed. |
| **Find a seat** | Ranks the open spaces and names one, with the reason. Quiet dominates; a space reported full is pushed down however quiet it is. |
| **Book a room** | Pick a reservable space, a day, a start time and a length. The app builds the Outlook event and hands it over: a prefilled compose link, or a downloadable invite. |
| **Duty controls** | RA-only. Set your status, post a templated alert, add updates, post the all-clear, add and cancel events. |

## Who can change what

Two different answers, for two different reasons.

| | Residents | RA staff |
|---|---|---|
| Read everything | yes | yes |
| Report noise and free seats | **yes** | yes |
| RSVP to an event | **yes** | yes |
| Prepare a room booking | yes | yes |
| Set the duty status | no | yes |
| Post, update or clear an alert | no | yes |
| Add or cancel an event | no | yes |

**Notices and events are RA-only** because they are the building speaking, not a
resident speaking. An alert anyone can post is an alert nobody can act on, and a calendar
anyone can edit stops being the schedule. Alerts stay templated, so the exit route and
muster point are attached whoever posts them, and a cancelled event can be put back from
the duty console.

**Noise and seats are open to everyone**, with no account and no passcode, because that
half of the app is worth nothing if people cannot contribute. Six RAs cannot keep six
study spaces current; the people sitting in them can. Reports are anonymous and expire
after 45 minutes.

Staff mode is behind the passcode in `staffAccess` in `data.js`, and every staff-only
write in `store.js` refuses when it is off. **That passcode is a demo gate, not
security** — it ships in a file the browser downloads. It stops a resident flipping the
switch by accident and shows the shape of the real thing; a deployment replaces it with
your university login, checked on a server.

## Screens

| Screen | What it answers |
|---|---|
| **Home** | What do you need? A hero that states the single most important thing right now, then six large targets that launch the flows above. First-time users get a four-point explainer. |
| **Alerts** | What is happening, and what do I do? With no alert it shows your standing exit route, the muster point, and a button to practise the walk-out. With one active it takes over. |
| **On call** | Who is on tonight and the next five nights, plus the one duty phone number that always reaches them. |
| **Exits** | A floor plan you can touch. Tap any stairwell and it draws the corridor route from your room and gives the distance; tap any room to see its nearest exit or make it yours. |
| **Study** | Resident-reported noise and seats. Reports expire after 45 minutes. |
| **Book** | The spaces you have to reserve, what the rules are, and the handoff to Outlook. |
| **Events** | A month grid with event dots, RSVPs with live counts, and month navigation. RA staff get add and cancel here. |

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

**Distances are computed, not typed.** Rather than hand-entering a figure for every room,
the app works out where a room sits along the corridor and derives its distance to each
stairwell from the plan geometry in `data.js`. That is what makes "which room is yours?"
worth asking: room 317B gets Stair B at 30 ft, room 319 gets Stair C at 65 ft, and the
floor plan draws the difference. A real deployment should replace the estimate with
surveyed distances from the housing office.

## Booking a room through Outlook

Some spaces are only bookable by making an Outlook event and putting the room on it. This
app does that part for you, and is honest about the part it cannot do.

**What it does.** You pick the room, the day, the start time and the length, and it builds
the event: subject, local start and end, the room in Location, and the room's resource
mailbox as an invited attendee. Then one of two handoffs — a prefilled Outlook-on-the-web
compose link, or a downloadable `.ics` for Outlook desktop and Apple Calendar. If you
would rather do it by hand, the exact Location string and the exact mailbox address are
on screen with copy buttons, next to the four steps.

**The part people get wrong, and the reason this screen exists.** Typing the room into the
Location box reserves nothing. In Exchange a room is a mailbox: it has to be *invited*,
and it has to *accept*. The handoff always invites it.

**What it cannot do, and why.** It cannot tell you whether a slot is already taken, and it
cannot confirm your booking. Reading a university calendar means a signed-in connection to
Microsoft 365, and a page served from GitHub Pages has nowhere safe to hold one — this app
never asks for a password and never holds a token. So after the handoff it asks you
whether the room accepted, rather than claiming to know. Two ways to close that gap, both
from your side:

1. **Publish the room calendars in Outlook** and paste the HTML URL into
   `booking.availabilityEmbedUrl` in `data.js`. The Book screen then shows what is already
   taken, in a frame, read-only. No code change.
2. **Put a small server in front of Microsoft Graph.** That needs an Azure AD app
   registration and admin consent from your IT service desk, and it is the only route to
   real availability and real confirmation.

Everything else is in `data.js`: `booking` for the tenant's compose URL and the steps, and
a `booking` block on each study space for its Location string, its mailbox, its hours and
its rules.

## On a computer as well as a phone

It is still phone-first — the tab bar sits along the bottom edge where a thumb reaches it,
and nothing above 900px changes that. From 900px up the same navigation stands up as a
rail down the left, content takes a second column, the sheets become dialogs in the middle
of the window, and these work:

| Key | What it does |
|---|---|
| `1` – `6` | Jump to a tab, left to right |
| `B` `R` `F` `H` `E` | Book a room / Report a space / Find a seat / Get help / Walk me out |
| `,` | Settings |
| `?` | The shortcut list |
| `Esc` | Close whatever is open |

Shortcuts are ignored while you are typing in a field.

## Two roles, one app

Residents read, report and RSVP. RA staff also write the notices and the calendar. Unlock
**staff mode** in Settings with the passcode (`4120` in the demo) to get the duty console:
your status, the alert composer, updates, the all-clear, and adding or cancelling events.
The controls appear inline on the screens residents already use rather than in a separate
admin app, so a duty RA can change status in two taps.

In a real deployment staff mode comes from a staff login, not a passcode in a file.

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

- `staffAccess` — the staff passcode, and the hint shown under it
- `booking` — your tenant's Outlook compose URL, the booking steps, and optionally a
  published room calendar to embed
- `building` — name, muster point, quiet hours, AED and extinguisher locations
- `resident` — room, floor, nearest stair and the distances to each exit
- `contacts` — the duty phone, your university police number
- `stairs` — one entry per stairwell, with which is an exit and which holds the refuge
- `floors` — room ranges per floor, or named spaces for floors without bedrooms
- `staff` and `rotation` — your RAs and the duty rotation
- `studySpaces` — the rooms people actually study in, with seat counts. Add a `booking`
  block (Location string, resource mailbox, hours, max length, rules) to any space that
  has to be reserved
- `events` — use real `date` values like `"2026-11-28"` instead of `dayOffset`

Dates in the demo are written as offsets from today so the prototype never looks stale.
The app accepts either form.

## How it is built

```
index.html     app shell: header, view container, tab bar
app.css        design tokens, then components; light and dark
data.js        ALL building content — the file you edit
store.js       live state in localStorage, report expiry, and the staff gate
app.js         routing, the seven screens, the flows and the Outlook handoff
sw.js          offline cache for the app shell
icons/         app icons, generated from icon.svg
```

Plain HTML, CSS and JavaScript with no framework and no build step, so it can be hosted
on anything and read by anyone who picks it up next. Routes are hash fragments
(`#now`, `#exits`). Fonts come from Google Fonts with real fallback stacks, so the app
still renders correctly offline.

Accessibility: real buttons and links throughout, a skip link, visible focus rings,
44px touch targets, `aria-live` on the alert banner, keyboard shortcuts with a focus trap
in every dialog, and `prefers-reduced-motion` honoured.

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
   reports. This is the big one. Any small hosted database works, and it is what turns
   the muster-point check-in from a personal note into the roster an RA actually needs
   during a sweep.
2. **Accounts and roles.** Residents see their own room's exit route; RA mode comes from a
   staff login.
3. **Push notifications.** Installed web apps support push on Android and on iOS 16.4+.
   An alert should reach a sleeping phone.
4. **Microsoft Graph for room bookings.** The handoff works, but real availability and a
   real confirmation need a server, an Azure AD app registration and admin consent.
   Publishing the room calendars and setting `booking.availabilityEmbedUrl` is the
   no-code half of this and worth doing first.
5. **Surveyed exit distances.** The app estimates them from corridor geometry. Real
   numbers, checked against the posted plan, should replace the estimate.
6. **Report trust.** Rate limiting and some weighting, so one person cannot mark every
   space "loud".
7. **Real floor plans.** The schematic is built from room ranges. Tracing the actual plans
   would be better.

## License

MIT — see [LICENSE](LICENSE).
