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
    quietHoursStart: '22:00',
    quietHoursEnd: '08:00',
    quietHours: '10:00 PM - 8:00 AM',
    planRevised: 'August 2026',
    aed: 'First floor lobby, beside the mail room',
    extinguishers: 'Stair A and Stair B landings, every floor',
    firePanelZone: 'Zone 2 covers the third floor east wing',
    lastDrillDayOffset: -16,
    lastDrillTime: '2:10 PM'
  },

  /* ---- the resident the app opens with --------------------------------
     Only a fallback. On first run the app asks which room is yours and
     stores the answer; everything after that is derived from it. --------- */
  resident: {
    room: '317B',
    floorId: '3'
  },

  /* ---- how far things are ----------------------------------------------
     Rather than hand-entering a distance for every room, the app estimates
     it from where the room sits along the corridor. `stairPositions` are in
     room-widths from the west end. A real deployment would replace this with
     surveyed per-room distances from the housing office. ------------------ */
  geometry: {
    roomSpacingFeet: 32,
    baseFeet: 12,
    stairPositions: { west: -0.6, center: 2.5, east: 5.6 }
  },

  /* ---- phone numbers --------------------------------------------------- */
  contacts: {
    dutyPhone: '(814) 555-0142',
    dutyPhoneNote: 'Always reaches whoever is on call',
    emergency: '911',
    policeName: 'University Police',
    police: '(814) 555-1111',
    counselingName: 'Counseling crisis line',
    counseling: '(814) 555-0300',
    maintenanceName: 'Facilities, non-urgent',
    maintenance: '(814) 555-0180',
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

  /* ---- what hangs on the wall, and where it shows on the plan ----------
     Each entry is drawn as a symbol on the floor plan and listed in the key
     under it, so the key doubles as the answer to "where is it, then?" on a
     floor that has none.

       atStairs  true for every stairwell, or a list of letters
       at        the cells it sits on: { floorId, space } for a named space,
                 { floorId, room } for a bedroom number

     `building.aed` and `building.extinguishers` are still the sentences the
     app says out loud elsewhere. This is only where the symbols land, so
     keep the two in step. ------------------------------------------------- */
  fixtures: [
    {
      id: 'ext', kind: 'extinguisher', label: 'Fire extinguisher',
      where: 'Stair A and Stair B landings, every floor',
      atStairs: ['A', 'B']
    },
    {
      id: 'aed', kind: 'aed', label: 'AED (defibrillator)',
      where: 'First floor lobby, beside the mail room',
      at: [{ floorId: '1', space: 'Main lobby' }]
    }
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

  /* ---- the residents each RA is responsible for -------------------------
     RAs run one-to-one check-ins with the residents on their wing, and the
     notes from those conversations are how anything gets followed up.

     READ THIS BEFORE YOU PUT REAL NAMES HERE. In the United States a note an
     RA writes about a resident is part of that student's education record
     under FERPA, and the university has a system of record for it. This
     prototype keeps notes in one browser's localStorage, unencrypted, with
     no login and no audit trail: anyone holding that laptop can read them.
     That is fine for a demo with invented people and wrong for real ones.
     Before this carries a real conversation, ask residence life which system
     the notes belong in, and have this one write there instead. ------------ */
  residents: [
    { id: 'p1', name: 'Alex Mercer', room: '317', raId: 'ja', email: 'alex.mercer@example.edu' },
    { id: 'p2', name: 'Bea Olsson', room: '318', raId: 'ja', email: 'bea.olsson@example.edu' },
    { id: 'p3', name: 'Caleb Ihejirika', room: '319', raId: 'ja', email: 'caleb.i@example.edu' },
    { id: 'p4', name: 'Dani Fuentes', room: '320', raId: 'ja', email: 'dani.fuentes@example.edu' },
    { id: 'p5', name: 'Emre Kaya', room: '321', raId: 'ja', email: 'emre.kaya@example.edu' },
    { id: 'p6', name: 'Farah Siddiqui', room: '322', raId: 'ja', email: 'farah.s@example.edu' },
    { id: 'p7', name: 'Gus Lindqvist', room: '412', raId: 'ta', email: 'gus.l@example.edu' },
    { id: 'p8', name: 'Hana Watanabe', room: '413', raId: 'ta', email: 'hana.w@example.edu' },
    { id: 'p9', name: 'Ivo Marchetti', room: '414', raId: 'ta', email: 'ivo.m@example.edu' },
    { id: 'p10', name: 'Jules Harper', room: '212', raId: 'rs', email: 'jules.harper@example.edu' },
    { id: 'p11', name: 'Kiran Patel', room: '213', raId: 'rs', email: 'kiran.patel@example.edu' },
    { id: 'p12', name: 'Lena Brandt', room: '112', raId: 'mo', email: 'lena.brandt@example.edu' }
  ],

  /* ---- one-to-one check-ins ---------------------------------------------
     `purposes` are the reasons an RA books time with a resident. Keeping
     them as a short list rather than free text means a note can later be
     found by what the conversation was about. `promptsFor` gives the RA
     something to ask, which matters most for the conversations nobody
     enjoys starting. ------------------------------------------------------ */
  oneOnOne: {
    defaultMinutes: 20,
    defaultPlace: '3 East lounge',
    places: ['3 East lounge', 'Duty desk, first floor', 'Basement group room', 'Hartwick Cafe', 'Their room'],
    purposes: [
      { id: 'firstmonth', label: 'First-month check-in', prompts: ['How is the room working out?', 'Have you found people to eat with?', 'Anything you expected that has not happened?'] },
      { id: 'midsem', label: 'Mid-semester check-in', prompts: ['How are classes going?', 'Are you sleeping?', 'What would make this floor better?'] },
      { id: 'roommate', label: 'Roommate conversation', prompts: ['What has been happening, in your words?', 'What have you already tried?', 'What would a good outcome look like?'] },
      { id: 'followup', label: 'Follow-up', prompts: ['Has anything changed since we spoke?', 'Did the thing we agreed happen?'] },
      { id: 'wellbeing', label: 'Wellbeing check', prompts: ['How have the last couple of weeks been?', 'Who else knows about this?', 'Would it help if I walked over with you?'] },
      { id: 'policy', label: 'Policy conversation', prompts: ['Tell me what happened.', 'What is your understanding of the rule?', 'What happens next, and by when?'] }
    ],
    noteWarning: 'Prototype only: these notes sit unencrypted in this browser. Do not write anything here about a real resident.'
  },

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

  /* ---- who may post notices and events ---------------------------------
     Residents read alerts and events and may RSVP. Only RA staff can post,
     update or cancel them, and RA mode is behind this passcode.

     THIS IS A DEMO GATE, NOT SECURITY. The passcode sits in a file the
     browser downloads, so anyone determined can read it. It exists so that a
     resident cannot flip the switch by accident, and so the prototype shows
     the shape of the real thing: in a deployment, replace it with your
     university single sign-on and check the staff role on a server. --------- */
  staffAccess: {
    passcode: '4120',
    hint: 'Ask your area coordinator',
    roleNote: 'Set by your staff login in a real deployment'
  },

  /* ---- reserving a room through Outlook --------------------------------
     These spaces are booked by making an Outlook event and setting its
     LOCATION to the room. The room is a place on the event, not a person on
     the invitation, so nothing is sent to it and nothing replies.

     This app prepares that event and hands it over. Two ways, neither of
     which needs a login on this side:
       1. `composeUrl` opens Outlook on the web with the subject, times and
          location already filled in. Check it against your tenant: most are
          outlook.office.com, some are outlook.office365.com, and a personal
          account is outlook.live.com.
       2. A generated .ics file, for Outlook desktop and Apple Calendar.

     The `location` on each space has to match what your housing office uses,
     character for character, because that string is the booking.

     `availabilityEmbedUrl` is optional and empty by default. Outlook can
     publish a calendar and give you an HTML URL; paste one here and the Book
     tab shows it in a frame so residents can see what is already taken. ----- */
  booking: {
    enabled: true,
    composeUrl: 'https://outlook.office.com/calendar/deeplink/compose',
    defaultMinutes: 60,
    lengthOptions: [30, 60, 90, 120],
    availabilityEmbedUrl: '',
    availabilityNote: 'This app cannot see what is already booked. Check the room calendar in Outlook before you save.',
    accountNote: 'Use your university account, not a personal one.',
    steps: [
      'Open the event in Outlook from the button below. The subject, time and location are already filled in.',
      'Check the Location field reads exactly as it does here. Room Finder will also set it for you.',
      'Save the event. The room is booked under that location.'
    ]
  },

  /* ---- study spaces ----------------------------------------------------
     `booking` turns a space into a reservable room. Leave it off and the
     space is first-come, first-served. ------------------------------------ */
  studySpaces: [
    { id: 'quiet4', name: '4th floor quiet lounge', where: 'Floor 4, north end', seats: 14, quietHours: true },
    {
      id: 'study3e', name: '3 East study room', where: 'Floor 3, beside Stair B', seats: 6,
      booking: {
        location: 'Hartwick Hall 3 East Study Room',
        maxMinutes: 120,
        hours: '8:00 AM to 11:00 PM',
        rules: [
          'Two hours at a time, and you can only hold one booking a day',
          'The room unlocks with your ID card five minutes before the start',
          'Check the room calendar in Outlook first so you do not double-book',
          'A booking lapses if nobody arrives within fifteen minutes'
        ]
      }
    },
    {
      id: 'group', name: 'Basement group room', where: 'Basement, has whiteboards', seats: 8,
      booking: {
        location: 'Hartwick Hall Basement Group Room',
        maxMinutes: 180,
        hours: '7:00 AM to midnight',
        rules: [
          'Three hours at a time',
          'Groups of three or more take priority, so say how many of you there are',
          'Wipe the boards before you leave'
        ]
      }
    },
    { id: 'mainlounge', name: 'Main lounge', where: 'First floor', seats: 20 },
    { id: 'laundry', name: 'Laundry mezzanine nook', where: 'Between floors 1 and 2', seats: 4 },
    {
      id: 'cafe', name: 'Hartwick Cafe tables', where: 'First floor', seats: 24, closed: true, opensAt: '7:00 AM',
      booking: {
        location: 'Hartwick Hall Cafe Back Tables',
        maxMinutes: 90,
        hours: '7:00 AM to 4:00 PM',
        rules: [
          'Only the four back tables are bookable',
          'Ninety minutes at a time',
          'The cafe is closed outside those hours, so do not book then'
        ]
      }
    }
  ],

  /* ---- the noise levels residents can report --------------------------
     `means` is the line the key under the study list prints beside each
     label. Write it as advice, not as a definition of the colour: someone
     reading the key wants to know whether to walk over there. ------------ */
  noiseLevels: [
    { id: 'quiet', label: 'Quiet', tone: 'good', score: 0,
      means: 'Typing and page-turning. Go here to read or revise.' },
    { id: 'talking', label: 'Some talking', tone: 'warn', score: 1,
      means: 'Fine for group work or headphones, hard for close reading.' },
    { id: 'loud', label: 'Loud', tone: 'crit', score: 2,
      means: 'A conversation you would have to talk over. Try elsewhere.' }
  ],

  /* ---- the two labels the app adds by itself ---------------------------
     Neither is something a resident reported, so neither belongs in
     noiseLevels, but both appear on the cards and so both belong in the
     key. {minutes} becomes the report expiry. ----------------------------- */
  noiseExtraStates: [
    { label: 'No report', tone: 'muted',
      means: 'Nobody has said anything in the last {minutes} minutes. Unknown, not empty.' },
    { label: 'Closed', tone: 'muted',
      means: 'Shut right now. The card says when it opens again.' }
  ],

  /* ---- "Get help" triage -----------------------------------------------
     Each topic ends somewhere specific, with a line about what to say. The
     point is that nobody has to decide in the moment whether their problem
     is a 911 problem. ----------------------------------------------------- */
  helpTopics: [
    {
      id: 'fire', label: 'Fire, smoke or the alarm is sounding', tone: 'crit',
      contact: 'emergency', headline: 'Get out first, then call 911',
      say: 'Say Hartwick Hall, your floor and room, and what you saw.',
      steps: [
        'Leave by the nearest exit stair now',
        'Call 911 once you are outside',
        'Then call the duty phone so the RA knows you are out'
      ],
      startGuide: true
    },
    {
      id: 'medical', label: 'Someone is hurt or unwell', tone: 'crit',
      contact: 'emergency', headline: 'Call 911 now',
      say: 'Say Hartwick Hall, the room number, what happened, and whether they are breathing.',
      steps: [
        'Stay with them',
        'Send someone to the lobby to meet the ambulance',
        'Call the duty phone after 911, not before'
      ]
    },
    {
      id: 'crisis', label: 'Someone is in a mental health crisis', tone: 'crit',
      contact: 'counseling', headline: 'Call the crisis line, and 911 if they are in danger',
      say: 'You do not need the right words. Say where you are and what you are worried about.',
      steps: [
        'Do not leave them alone',
        'Call 911 instead if they are in immediate danger',
        'Tell the RA afterwards so they can follow up'
      ]
    },
    {
      id: 'threat', label: 'Someone is threatening or will not leave', tone: 'crit',
      contact: 'police', headline: 'Call University Police',
      say: 'Say Hartwick Hall, the floor, and what the person is doing.',
      steps: [
        'Get somewhere with a door that locks',
        'Call 911 instead if anyone is being hurt',
        'Do not try to remove them yourself'
      ]
    },
    {
      id: 'lockout', label: 'I am locked out of my room', tone: 'accent',
      contact: 'duty', headline: 'Call the duty phone',
      say: 'Say your name, your room number and that you are locked out.',
      steps: [
        'The RA on duty brings the loan key',
        'Have your ID card ready',
        'Repeat lockouts can carry a fee, so ask'
      ]
    },
    {
      id: 'noise', label: 'It is too loud to sleep or study', tone: 'accent',
      contact: 'duty', headline: 'Report it first, then call if it does not stop',
      say: 'Say the floor and roughly where the noise is coming from.',
      steps: [
        'A report is anonymous and takes one tap',
        'During quiet hours the RA will come and knock',
        'You never have to confront anyone yourself'
      ],
      startReport: true
    },
    {
      id: 'maintenance', label: 'Something is broken, leaking or smells', tone: 'accent',
      contact: 'duty', headline: 'Water, gas or electrical: call the duty phone now',
      say: 'Say the room number and what you can see or smell.',
      steps: [
        'Anything leaking or electrical is urgent, call rather than wait',
        'A dripping tap or a dead bulb can go to Facilities in the morning',
        'Gas smell: leave the area first, then call 911'
      ]
    },
    {
      id: 'other', label: 'Something else', tone: 'accent',
      contact: 'duty', headline: 'Call the duty phone',
      say: 'Whatever it is, the RA on duty would rather you called.',
      steps: [
        'There is no wrong reason to call the duty phone',
        'If nobody picks up, call again, it rings through to a backup'
      ]
    }
  ],

  /* ---- what the dot beside each of those options means -----------------
     The list above is colour-coded by who ends up answering the phone. A
     colour nobody has explained is decoration, and no use at all to anyone
     who cannot see it, so the app prints this key underneath the list. Only
     the tones your own helpTopics actually use are shown, so you can delete
     a line here without leaving a gap. Drop the whole block and the key
     disappears, which is the other way to settle it. ---------------------- */
  helpToneKey: {
    crit: 'Emergency \u2014 911, the police or the crisis line answers',
    warn: 'Worth a call tonight rather than in the morning',
    accent: 'The duty phone \u2014 the RA on call answers, any hour',
    good: 'Can wait until the morning'
  },

  /* ---- the evacuation guide -------------------------------------------
     {stair} {directions} {exitsTo} {muster} {musterNote} are filled in from
     the resident's own room. ---------------------------------------------- */
  evacuation: {
    steps: [
      {
        id: 'ready', title: 'Shoes, keys, phone',
        detail: 'Do not stop to pack anything else. Take your keys so you can get back in afterwards.'
      },
      {
        id: 'door', title: 'Feel the door before you open it',
        detail: 'If the door or the handle is hot, leave it shut. Use the other stair, or stay in your room and call 911.'
      },
      {
        id: 'close', title: 'Close your door behind you',
        detail: 'A closed door slows the fire down for everyone else on the floor. Do not lock yourself out of the corridor.'
      },
      {
        id: 'stair', title: 'Go to {stair}',
        detail: '{directions}. Never the elevator, even if it looks fine.',
        showPlan: true
      },
      {
        id: 'down', title: 'Down the stairs and outside',
        detail: 'Keep to one side so firefighters can come up past you. {stair} comes out at the {exitsTo}.'
      },
      {
        id: 'muster', title: 'Walk to {muster}',
        detail: '{musterNote} Do not go back for anything.',
        final: true
      }
    ]
  },

  /* ---- what the home screen explains to a first-time user ------------- */
  tour: [
    {
      title: 'It tells you if the RA is actually here',
      body: 'Not just who is on duty, but whether they are at the desk, somewhere in the building, or out, and how long ago that was true.'
    },
    {
      title: 'It knows which exit is yours',
      body: 'Tell it your room and it works out your nearest stair and how far it is, then walks you out step by step if the alarm goes.'
    },
    {
      title: 'The study spaces are reported by residents',
      body: 'Whoever is sitting there says how loud it is and how many seats are free. Reports expire after 45 minutes.'
    },
    {
      title: 'One number reaches whoever is on duty',
      body: 'If you are not sure whether something is a 911 problem, Get help will work it out with you.'
    }
  ],

  /* ---- RA events ------------------------------------------------------- */
  events: [
    { id: 'e1', dayOffset: 0, time: '2:00 PM', title: 'Thanksgiving leftovers potluck', where: 'Main lounge, first floor', hostId: 'mo', scope: 'Hall-wide', going: 14 },
    { id: 'e2', dayOffset: 0, time: '9:30 PM', title: 'Finals fuel: late-night pancakes', where: '3 East kitchen', hostId: 'ja', scope: '3 East', note: 'Ends before quiet hours', going: 9 },
    { id: 'e3', dayOffset: 2, time: '7:00 PM', title: 'Quiet study hall, early start', where: '4th floor lounge', hostId: 'ta', scope: 'Floor 4', going: 6 },
    { id: 'e4', dayOffset: 4, time: '6:30 PM', title: 'Care-package assembly', where: 'Basement group room', hostId: 'rs', scope: 'Wellness', going: 11 },
    { id: 'e5', dayOffset: 7, time: '8:00 PM', title: 'Floor meeting: spring room selection', where: '3 East lounge', hostId: 'ja', scope: '3 East', going: 3 },
    { id: 'e6', dayOffset: 10, time: '7:30 PM', title: 'De-stress night: therapy dogs', where: 'Main lobby', hostId: 'mo', scope: 'Hall-wide', going: 22 },
    { id: 'e7', dayOffset: -3, time: '6:00 PM', title: 'Hall dinner swap', where: 'Main lounge', hostId: 'rs', scope: 'Hall-wide', going: 17 },
    { id: 'e8', dayOffset: -7, time: '9:00 PM', title: 'Midterm snack run', where: '3 East kitchen', hostId: 'ja', scope: '3 East', going: 12 },
    { id: 'e9', dayOffset: -16, time: '2:10 PM', title: 'Fire drill (scheduled)', where: 'Whole building', hostId: 'dw', scope: 'Required', going: 0 },
    { id: 'e10', dayOffset: -20, time: '7:00 PM', title: 'Budgeting workshop', where: 'Main lounge', hostId: 'ta', scope: 'Hall-wide', going: 8 },
    { id: 'e11', dayOffset: -24, time: '8:30 PM', title: 'Movie night', where: 'Main lounge', hostId: 'mo', scope: 'Hall-wide', going: 26 }
  ],

  /* ---- alert templates -------------------------------------------------
     An RA picks one of these rather than typing free text, so the exit and
     muster lines can never be left out of an alert. ----------------------- */
  alertTemplates: [
    {
      id: 'fire', label: 'Fire alarm', headline: 'Fire alarm - evacuate now',
      severity: 'critical', evacuate: true,
      instruction: 'Leave by the nearest exit stair. Do not use the elevators.'
    },
    {
      id: 'drill', label: 'Fire drill (scheduled)', headline: 'Fire drill in progress',
      severity: 'drill', evacuate: true,
      instruction: 'Leave by the nearest exit stair. Attendance is taken at the muster point.'
    },
    {
      id: 'shelter', label: 'Shelter in place', headline: 'Shelter in place',
      severity: 'critical', evacuate: false,
      instruction: 'Go inside, lock your door, stay away from windows and wait for the all-clear.'
    },
    {
      id: 'utility', label: 'Utility outage', headline: 'Utility outage',
      severity: 'notice', evacuate: false,
      instruction: 'Stay where you are. Report anything unsafe to the duty phone.'
    },
    {
      id: 'other', label: 'Other notice', headline: 'Notice from residence life',
      severity: 'notice', evacuate: false, instruction: ''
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
