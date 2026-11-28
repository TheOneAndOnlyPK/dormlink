/* ============================================================================
   DormLink — building data
   ----------------------------------------------------------------------------
   THIS IS THE FILE YOU EDIT. Everything below is placeholder content for a
   fictional building. Replace it with your own and the whole app follows.

   Before you change the exit and refuge information, read the printed
   evacuation plan posted beside your stairwells and match it exactly. An app
   that contradicts the posted plan is more dangerous than no app at all.

   Dates are written as offsets in days from "today" so the demo never looks
   stale. A real deployment replaces `dayOffset` with a real `date` of the form
   "2026-11-28" — the app accepts either.
   ============================================================================ */

window.DORMLINK = {

  /* ---- the building ---------------------------------------------------- */
  building: {
    name: 'Hartwick Hall',
    musterPoint: 'Parking Lot 4, east side',
    musterNote: 'Stay off Shortlidge Road so the fire lane stays clear.',
    quietHours: '10:00 PM - 8:00 AM',
    planRevised: 'August 2026',
    aed: 'First floor lobby, beside the mail room',
    extinguishers: 'Stair A and Stair B landings, every floor',
    firePanelZone: 'Zone 2 covers the third floor east wing',
    lastDrillDayOffset: -16,
    lastDrillTime: '2:10 PM'
  },

  /* ---- who is using the app -------------------------------------------
     In a real deployment this comes from the resident's login, and the exit
     distances are stored per room by the housing office. ------------------ */
  resident: {
    room: '317B',
    floorId: '3',
    wing: '3 East',
    nearestStair: 'B',
    directions: 'Turn left out of your door',
    exitDistanceFeet: { B: 40, A: 95, C: 170 }
  },

  /* ---- phone numbers --------------------------------------------------- */
  contacts: {
    dutyPhone: '(814) 555-0142',
    dutyPhoneNote: 'Always reaches whoever is on call',
    emergency: '911',
    policeName: 'University Police',
    police: '(814) 555-1111',
    gradAssistant: { name: 'Priya Raman', note: 'reached through the duty phone' },
    areaCoordinator: { name: 'Dana Whitfield', note: 'weekdays, 9 to 5' }
  },

  /* ---- stairwells, which run the full height of the building ------------
     side:  'west' | 'center' | 'east'  — where it sits on the floor plan
     kind:  'exit'   = a way out of the building
            'refuge' = also holds the area of refuge for mobility assistance
     exitsTo is written so it reads inside a sentence: "exit to the <exitsTo>". */
  stairs: [
    { letter: 'C', side: 'west', kind: 'exit', exitsTo: 'Shortlidge Road sidewalk' },
    { letter: 'A', side: 'center', kind: 'refuge', exitsTo: 'main lobby', refuge: 'Landing, floors 2 to 5' },
    { letter: 'B', side: 'east', kind: 'exit', exitsTo: 'courtyard' }
  ],

  /* ---- floors ----------------------------------------------------------
     Residential floors use `roomRange`: the app prefixes the floor id, so
     floor 3 with north [18, 23] renders rooms 318 to 323.
     Floors without bedrooms list their `spaces` instead. ------------------ */
  floors: [
    { id: 'B', label: 'B', name: 'Basement', spaces: ['Laundry', 'Group study room', 'Bike storage', 'Mechanical'] },
    { id: '1', label: '1', name: 'First floor', spaces: ['Main lobby', 'Mail room', 'Cafe', 'Main lounge'] },
    { id: '2', label: '2', name: 'Second floor', wing: '2 West', roomRange: { north: [18, 23], south: [12, 17] } },
    { id: '3', label: '3', name: 'Third floor', wing: '3 East', roomRange: { north: [18, 23], south: [12, 17] } },
    { id: '4', label: '4', name: 'Fourth floor', wing: '4 East', roomRange: { north: [18, 23], south: [12, 17] } },
    { id: '5', label: '5', name: 'Fifth floor', wing: '5 West', roomRange: { north: [18, 23], south: [12, 17] } }
  ],

  /* ---- RA staff -------------------------------------------------------- */
  staff: [
    { id: 'ja', name: 'Jordan Alvarez', initials: 'JA', wing: '3 East' },
    { id: 'mo', name: 'Maya Okonkwo', initials: 'MO', wing: '1 West' },
    { id: 'ta', name: 'Tobi Adeyemi', initials: 'TA', wing: '4 East' },
    { id: 'rs', name: 'Rachel Stern', initials: 'RS', wing: '2 West' },
    { id: 'dw', name: 'Dana Whitfield', initials: 'DW', wing: 'Area coordinator' }
  ],

  /* ---- the duty rotation ----------------------------------------------
     `rotation[0]` is on duty on `rotationEpoch`, and it repeats from there.
     Put one-off swaps in `scheduleOverrides` keyed by date. --------------- */
  rotation: ['ja', 'mo', 'ta', 'rs', 'ja', 'mo', 'ta'],
  rotationEpoch: '2026-11-28',
  scheduleOverrides: {},
  shift: { start: '7:00 PM', end: '7:00 AM' },

  /* ---- the four status states an RA can set --------------------------- */
  statusStates: [
    { id: 'at_desk', label: 'At the duty desk', raLabel: 'At the duty desk', tone: 'good' },
    { id: 'in_building', label: 'In the building', raLabel: 'In the building', tone: 'good' },
    { id: 'out_of_building', label: 'Out of the building', raLabel: 'Out of the building', tone: 'warn' },
    { id: 'unavailable', label: 'On a call - please hold', raLabel: 'On a call - hold', tone: 'warn' }
  ],

  /* ---- study spaces ---------------------------------------------------- */
  studySpaces: [
    { id: 'quiet4', name: '4th floor quiet lounge', where: 'Floor 4, north end', seats: 14, quietHours: true },
    { id: 'study3e', name: '3 East study room', where: 'Floor 3, beside Stair B', seats: 6 },
    { id: 'group', name: 'Basement group room', where: 'Basement, has whiteboards', seats: 8 },
    { id: 'mainlounge', name: 'Main lounge', where: 'First floor', seats: 20 },
    { id: 'laundry', name: 'Laundry mezzanine nook', where: 'Between floors 1 and 2', seats: 4 },
    { id: 'cafe', name: 'Hartwick Cafe tables', where: 'First floor', seats: 24, closed: true, opensAt: '7:00 AM' }
  ],

  /* ---- the noise levels residents can report -------------------------- */
  noiseLevels: [
    { id: 'quiet', label: 'Quiet', tone: 'good' },
    { id: 'talking', label: 'Some talking', tone: 'warn' },
    { id: 'loud', label: 'Loud', tone: 'crit' }
  ],

  /* ---- RA events ------------------------------------------------------- */
  events: [
    { id: 'e1', dayOffset: 0, time: '2:00 PM', title: 'Thanksgiving leftovers potluck', where: 'Main lounge, first floor', hostId: 'mo', scope: 'Hall-wide' },
    { id: 'e2', dayOffset: 0, time: '9:30 PM', title: 'Finals fuel: late-night pancakes', where: '3 East kitchen', hostId: 'ja', scope: '3 East', note: 'Ends before quiet hours' },
    { id: 'e3', dayOffset: 2, time: '7:00 PM', title: 'Quiet study hall, early start', where: '4th floor lounge', hostId: 'ta', scope: 'Floor 4' },
    { id: 'e4', dayOffset: 4, time: '6:30 PM', title: 'Care-package assembly', where: 'Basement group room', hostId: 'rs', scope: 'Wellness' },
    { id: 'e5', dayOffset: 7, time: '8:00 PM', title: 'Floor meeting: spring room selection', where: '3 East lounge', hostId: 'ja', scope: '3 East' },
    { id: 'e6', dayOffset: 10, time: '7:30 PM', title: 'De-stress night: therapy dogs', where: 'Main lobby', hostId: 'mo', scope: 'Hall-wide' },
    { id: 'e7', dayOffset: -3, time: '6:00 PM', title: 'Hall dinner swap', where: 'Main lounge', hostId: 'rs', scope: 'Hall-wide' },
    { id: 'e8', dayOffset: -7, time: '9:00 PM', title: 'Midterm snack run', where: '3 East kitchen', hostId: 'ja', scope: '3 East' },
    { id: 'e9', dayOffset: -16, time: '2:10 PM', title: 'Fire drill (scheduled)', where: 'Whole building', hostId: 'dw', scope: 'Required' },
    { id: 'e10', dayOffset: -20, time: '7:00 PM', title: 'Budgeting workshop', where: 'Main lounge', hostId: 'ta', scope: 'Hall-wide' },
    { id: 'e11', dayOffset: -24, time: '8:30 PM', title: 'Movie night', where: 'Main lounge', hostId: 'mo', scope: 'Hall-wide' }
  ],

  /* ---- alert templates -------------------------------------------------
     An RA picks one of these rather than typing free text, so the exit and
     muster lines can never be left out of an alert. ----------------------- */
  alertTemplates: [
    {
      id: 'fire',
      label: 'Fire alarm',
      headline: 'Fire alarm - evacuate now',
      severity: 'critical',
      evacuate: true,
      instruction: 'Leave by the nearest exit stair. Do not use the elevators.'
    },
    {
      id: 'drill',
      label: 'Fire drill (scheduled)',
      headline: 'Fire drill in progress',
      severity: 'drill',
      evacuate: true,
      instruction: 'Leave by the nearest exit stair. Attendance is taken at the muster point.'
    },
    {
      id: 'shelter',
      label: 'Shelter in place',
      headline: 'Shelter in place',
      severity: 'critical',
      evacuate: false,
      instruction: 'Go inside, lock your door, stay away from windows and wait for the all-clear.'
    },
    {
      id: 'utility',
      label: 'Utility outage',
      headline: 'Utility outage',
      severity: 'notice',
      evacuate: false,
      instruction: 'Stay where you are. Report anything unsafe to the duty phone.'
    },
    {
      id: 'other',
      label: 'Other notice',
      headline: 'Notice from residence life',
      severity: 'notice',
      evacuate: false,
      instruction: ''
    }
  ],

  /* ---- the state the app starts in ------------------------------------
     Seeded into the browser on first visit so the app never opens empty.
     `minutesAgo` keeps the timestamps looking live however long from now
     somebody opens it. Settings has a button to re-seed. ------------------ */
  demo: {
    status: {
      state: 'in_building',
      note: 'Second-floor lounge, not at the 3 East desk',
      minutesAgo: 4
    },
    alert: null,
    reports: [
      { spaceId: 'quiet4', noise: 'quiet', seatsOpen: 11, minutesAgo: 4 },
      { spaceId: 'quiet4', noise: 'quiet', seatsOpen: 12, minutesAgo: 19 },
      { spaceId: 'quiet4', noise: 'quiet', seatsOpen: 10, minutesAgo: 31 },
      { spaceId: 'study3e', noise: 'talking', seatsOpen: 2, minutesAgo: 12 },
      { spaceId: 'group', noise: 'loud', seatsOpen: 0, minutesAgo: 8 },
      { spaceId: 'group', noise: 'loud', seatsOpen: 1, minutesAgo: 17 },
      { spaceId: 'group', noise: 'talking', seatsOpen: 2, minutesAgo: 26 },
      { spaceId: 'mainlounge', noise: 'talking', seatsOpen: 9, minutesAgo: 20 },
      { spaceId: 'laundry', noise: 'quiet', seatsOpen: 3, minutesAgo: 38 }
    ]
  }
};
