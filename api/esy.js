
// ======================================================
// EASYSTEM - ESY ATTENDANCE ASSISTANT
// Supabase Auth + Attendance + GPS + DATE RANGE
// Vercel Serverless Function
// ======================================================

const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  "https://oaorsmayfosxrfahkxgi.supabase.co";

const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  "sb_publishable_Vx0EZwKgcNMQNLpmb6RtKw_wpwZ15Bz";

const TIME_ZONE = "Asia/Manila";

// ======================================================
// MONTHS
// ======================================================

const MONTHS = {
  january: 1, jan: 1,
  february: 2, feb: 2,
  march: 3, mar: 3,
  april: 4, apr: 4,
  may: 5,
  june: 6, jun: 6,
  july: 7, jul: 7,
  august: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  october: 10, oct: 10,
  november: 11, nov: 11,
  december: 12, dec: 12
};

const LABELS = {
  time_in: "Time In",
  time_out: "Time Out",
  lunch_break_out: "Lunch Break Out",
  lunch_break_in: "Lunch Break In",
  coffee_break_out: "Coffee Break Out",
  coffee_break_in: "Coffee Break In"
};

const ORDER = Object.keys(LABELS);

const FIELDS = {
  time_in: [
    "time_in", "time in", "clock in", "clock-in",
    "check in", "check-in", "start work",
    "started work", "start my shift",
    "arrival time", "arrival",
    "nag-time in", "nag time in",
    "oras ng pasok", "oras ng pagpasok",
    "pumasok", "pasok", "pagpasok",
    "what time did i arrive",
    "what time did i start",
    "when did i clock in"
  ],

  time_out: [
    "time_out", "time out", "clock out",
    "clock-out", "check out", "check-out",
    "finish work", "finished work", "end work",
    "end of shift", "departure time",
    "nag-time out", "nag time out",
    "oras ng uwi", "oras umuwi",
    "uwi", "umuwi",
    "what time did i leave",
    "what time did i finish",
    "when did i clock out"
  ],

  lunch_break_out: [
    "lunch_break_out", "lunch break out",
    "lunch out", "lb out", "lb-out", "lbo",
    "start lunch", "started lunch",
    "lunch break started", "go to lunch",
    "went to lunch", "nag-lb out",
    "nag lb out", "nag-lunch out",
    "what time did i go to lunch"
  ],

  lunch_break_in: [
    "lunch_break_in", "lunch break in",
    "lunch in", "lb in", "lb-in", "lbi",
    "return from lunch", "returned from lunch",
    "back from lunch", "balik galing lunch",
    "nag-lb in", "nag lb in",
    "what time did i return from lunch"
  ],

  coffee_break_out: [
    "coffee_break_out", "coffee break out",
    "coffee out", "cb out", "cb-out", "cbo",
    "start coffee break", "started coffee break",
    "coffee break started", "nag-cb out",
    "nag cb out"
  ],

  coffee_break_in: [
    "coffee_break_in", "coffee break in",
    "coffee in", "cb in", "cb-in", "cbi",
    "return from coffee break",
    "back from coffee break",
    "balik galing coffee break",
    "nag-cb in", "nag cb in"
  ]
};

// ======================================================
// DATE HELPERS
// ======================================================

function getManilaToday() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const get = type =>
    parts.find(p => p.type === type).value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

function validDate(year, month, day) {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) return null;

  const d = new Date(Date.UTC(year, month - 1, day));

  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() + 1 !== month ||
    d.getUTCDate() !== day
  ) return null;

  return [
    year,
    String(month).padStart(2, "0"),
    String(day).padStart(2, "0")
  ].join("-");
}

function addDays(date, amount) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + amount);

  return [
    d.getUTCFullYear(),
    String(d.getUTCMonth() + 1).padStart(2, "0"),
    String(d.getUTCDate()).padStart(2, "0")
  ].join("-");
}

function formatDate(date) {
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: TIME_ZONE,
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric"
  }).format(new Date(`${date}T12:00:00+08:00`));
}

// ======================================================
// DATE RANGE DETECTION
//
// Supports:
// December 1-15, 2026
// December 1 to December 15, 2026
// December 1 hanggang 15, 2026
// 2026-12-01 to 2026-12-15
// 12/01/2026 - 12/15/2026
// ======================================================

function parseDateRange(question) {
  const q = question.toLowerCase().trim();

  let m;

  // ISO RANGE

  m = q.match(
    /\b(\d{4})-(\d{1,2})-(\d{1,2})\s*(?:to|until|through|hanggang|[-–—])\s*(\d{4})-(\d{1,2})-(\d{1,2})\b/
  );

  if (m) {
    const start = validDate(+m[1], +m[2], +m[3]);
    const end = validDate(+m[4], +m[5], +m[6]);

    return validateRange(start, end);
  }

  // NUMERIC RANGE

  m = q.match(
    /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\s*(?:to|until|through|hanggang|[-–—])\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\b/
  );

  if (m) {
    const start = validDate(+m[3], +m[1], +m[2]);
    const end = validDate(+m[6], +m[4], +m[5]);

    return validateRange(start, end);
  }

  const monthPattern =
    "january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec";

  // December 1-15, 2026
  // December 1 to December 15, 2026
  // December 1 hanggang 15, 2026

  const rangeRegex = new RegExp(
    `\\b(${monthPattern})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:to|until|through|hanggang|[-–—])\\s*(?:(${monthPattern})\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s*,?\\s*(\\d{4})\\b`
  );

  m = q.match(rangeRegex);

  if (m) {
    const month1 = MONTHS[m[1]];
    const month2 = m[3] ? MONTHS[m[3]] : month1;
    const year = +m[5];

    const start = validDate(year, month1, +m[2]);
    const end = validDate(year, month2, +m[4]);

    return validateRange(start, end);
  }

  // December 1-15 without explicit year

  const noYearRegex = new RegExp(
    `\\b(${monthPattern})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:to|until|through|hanggang|[-–—])\\s*(?:(${monthPattern})\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\b`
  );

  m = q.match(noYearRegex);

  if (m) {
    const today = getManilaToday();
    const month1 = MONTHS[m[1]];
    const month2 = m[3] ? MONTHS[m[3]] : month1;

    let year = +today.slice(0, 4);

    if (month1 > +today.slice(5, 7)) year--;

    return validateRange(
      validDate(year, month1, +m[2]),
      validDate(year, month2, +m[4])
    );
  }

  return null;
}

function validateRange(start, end) {
  if (!start || !end || start > end) return null;

  const first = new Date(`${start}T12:00:00Z`);
  const last = new Date(`${end}T12:00:00Z`);

  const days = Math.round(
    (last - first) / 86400000
  ) + 1;

  // Prevent excessive database requests/output.

  if (days > 62) return null;

  return { start, end, days };
}

// ======================================================
// SINGLE DATE PARSER
// ======================================================

function parseDate(question) {
  const q = question.toLowerCase();
  const today = getManilaToday();

  let m;

  m = q.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);

  if (m) {
    return validDate(+m[1], +m[2], +m[3]);
  }

  m = q.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);

  if (m) {
    return validDate(+m[3], +m[1], +m[2]);
  }

  const monthPattern =
    "january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec";

  const monthRegex = new RegExp(
    `\\b(${monthPattern})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`
  );

  m = q.match(monthRegex);

  if (m) {
    const month = MONTHS[m[1]];
    const day = +m[2];

    let year = m[3]
      ? +m[3]
      : +today.slice(0, 4);

    if (!m[3] && month > +today.slice(5, 7)) {
      year--;
    }

    return validDate(year, month, day);
  }

  if (/\b(day before yesterday|two days ago)\b/.test(q)) {
    return addDays(today, -2);
  }

  if (/\b(yesterday|kahapon|nakaraang araw)\b/.test(q)) {
    return addDays(today, -1);
  }

  if (/\b(today|tonight|ngayon|ngayong araw)\b/.test(q)) {
    return today;
  }

  if (/\b(tomorrow|bukas)\b/.test(q)) {
    return addDays(today, 1);
  }

  const weekdays = {
    sunday: 0, sun: 0, linggo: 0,
    monday: 1, mon: 1, lunes: 1,
    tuesday: 2, tue: 2, tues: 2, martes: 2,
    wednesday: 3, wed: 3, miyerkules: 3,
    thursday: 4, thu: 4, thur: 4, thurs: 4, huwebes: 4,
    friday: 5, fri: 5, biyernes: 5,
    saturday: 6, sat: 6, sabado: 6
  };

  m = q.match(
    /\b(last|previous|nakaraang|noong nakaraang|noong)\s+(sunday|sun|linggo|monday|mon|lunes|tuesday|tue|martes|wednesday|wed|miyerkules|thursday|thu|huwebes|friday|fri|biyernes|saturday|sat|sabado)\b/
  );

  if (m) {
    const current = new Date(`${today}T12:00:00Z`).getUTCDay();

    let diff = (current - weekdays[m[2]] + 7) % 7;

    if (!diff) diff = 7;

    return addDays(today, -diff);
  }

  return null;
}

// ======================================================
// FIELD DETECTION
// ======================================================

function findField(question) {
  const q = question.toLowerCase();

  // Location

  if (
    /\b(where|location|address|saan|nasaan|lugar)\b/.test(q) &&
    /\b(time in|clock in|check in|pumasok|pagpasok|attendance|nag-time in|time-in)\b/.test(q)
  ) {
    return "time_in_location";
  }

  const entries = Object.entries(FIELDS).sort(
    (a, b) => b[1].join(" ").length - a[1].join(" ").length
  );

  for (const [field, terms] of entries) {
    if (terms.some(term => q.includes(term))) {
      return field;
    }
  }

  if (/\b(lunch|tanghalian)\b/.test(q)) {
    return /\b(return|balik|bumalik|in)\b/.test(q)
      ? "lunch_break_in"
      : "lunch";
  }

  if (/\b(coffee break|coffee|kape)\b/.test(q)) {
    return /\b(return|balik|bumalik|in)\b/.test(q)
      ? "coffee_break_in"
      : "coffee";
  }

  if (
    /\b(attendance|records|record|dtr|timesheet|time records)\b/.test(q) ||
    /\b(complete|all my times|buong attendance|lahat ng oras|lahat ng record|buong record|kumpleto)\b/.test(q) ||
    /\b(show|display|view|check|tingnan|pakita|ipakita)\b/.test(q)
  ) {
    return "all";
  }

  return null;
}

// ======================================================
// TIME FORMATTER
// ======================================================

function formatTime(value) {
  if (!value) return null;

  const s = String(value);

  if (s.includes("T")) {
    const d = new Date(s);

    if (Number.isNaN(d.getTime())) return s;

    return new Intl.DateTimeFormat("en-PH", {
      timeZone: TIME_ZONE,
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    }).format(d);
  }

  const m = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);

  if (!m) return s;

  const d = new Date(2000, 0, 1);

  d.setHours(+m[1], +m[2], +(m[3] || 0), 0);

  return d.toLocaleTimeString("en-PH", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  });
}

// ======================================================
// SUPABASE AUTH
// ======================================================

async function getEmployee(token) {
  const response = await fetch(
    `${SUPABASE_URL}/auth/v1/user`,
    {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`
      }
    }
  );

  if (!response.ok) {
    throw new Error("Hindi ma-verify ang login session. Mag-login ulit.");
  }

  const user = await response.json();

  if (!user?.id) {
    throw new Error("Invalid employee account.");
  }

  return user;
}

// ======================================================
// DATABASE REQUEST HELPER
// ======================================================

async function supabaseRequest(token, params) {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/attendance?${params}`,
    {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
        Accept: "application/json"
      }
    }
  );

  const body = await response.json();

  if (!response.ok) {
    console.error("Supabase error:", body);

    throw new Error(
      body.message ||
      "Hindi mabasa ang attendance. Suriin ang Supabase RLS policy at database columns."
    );
  }

  return body;
}

// ======================================================
// SINGLE DAY ATTENDANCE
// ======================================================

async function getAttendance(token, userId, date) {
  const params = new URLSearchParams({
    select: [
      "attendance_date",
      "time_in",
      "lunch_break_out",
      "lunch_break_in",
      "coffee_break_out",
      "coffee_break_in",
      "time_out",
      "latitude",
      "longitude"
    ].join(","),

    user_id: `eq.${userId}`,
    attendance_date: `eq.${date}`,
    limit: "1"
  });

  const rows = await supabaseRequest(token, params);

  return rows[0] || null;
}

// ======================================================
// DATE RANGE ATTENDANCE
// Fetch all records between two exact dates.
// ======================================================

async function getAttendanceRange(token, userId, range) {
  const params = new URLSearchParams({
    select: [
      "attendance_date",
      "time_in",
      "lunch_break_out",
      "lunch_break_in",
      "coffee_break_out",
      "coffee_break_in",
      "time_out",
      "latitude",
      "longitude"
    ].join(","),

    user_id: `eq.${userId}`,
    attendance_date: `gte.${range.start}`,
    limit: "1000",
    order: "attendance_date.asc"
  });

  params.set(
    "and",
    `(attendance_date.gte.${range.start},attendance_date.lte.${range.end})`
  );

  const rows = await supabaseRequest(token, params);

  return rows;
}

// ======================================================
// LOCATION
// ======================================================

function getLocation(row) {
  if (
    !row ||
    row.latitude == null ||
    row.longitude == null
  ) {
    return "No GPS location recorded";
  }

  const lat = Number(row.latitude);
  const lon = Number(row.longitude);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  ) {
    return "Invalid GPS coordinates";
  }

  const mapsUrl =
    `https://www.google.com/maps?q=${lat},${lon}`;

  return [
    `GPS: ${lat.toFixed(6)}, ${lon.toFixed(6)}`,
    `Google Maps: ${mapsUrl}`
  ].join("\n");
}

// ======================================================
// REVERSE GEOCODING
// Converts GPS into readable address.
// ======================================================

async function getAttendanceLocation(row) {
  if (
    !row ||
    row.latitude == null ||
    row.longitude == null
  ) {
    return {
      name: "No GPS location recorded",
      mapsUrl: null,
      coordinates: null
    };
  }

  const lat = Number(row.latitude);
  const lon = Number(row.longitude);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  ) {
    return {
      name: "Invalid GPS coordinates",
      mapsUrl: null,
      coordinates: null
    };
  }

  const mapsUrl =
    `https://www.google.com/maps?q=${lat},${lon}`;

  const coordinates =
    `${lat.toFixed(6)}, ${lon.toFixed(6)}`;

  try {
    const params = new URLSearchParams({
      format: "jsonv2",
      lat: String(lat),
      lon: String(lon),
      zoom: "18",
      addressdetails: "1"
    });

    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?${params}`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "EASYSTEM-Attendance/1.0"
        }
      }
    );

    if (!response.ok) throw new Error("Location lookup failed");

    const data = await response.json();

    return {
      name: data.display_name || coordinates,
      mapsUrl,
      coordinates
    };

  } catch (error) {
    console.error("Location error:", error.message);

    return {
      name: coordinates,
      mapsUrl,
      coordinates
    };
  }
}

// ======================================================
// SINGLE ATTENDANCE ANSWER
// ======================================================

async function answerFor(date, field, row) {
  const readable = formatDate(date);

  if (!row) {
    return [
      `Wala akong nakitang attendance record mo noong ${readable}.`,
      "",
      "Walang saved attendance record para sa eksaktong petsa at taon na hiniling mo.",
      "Hindi ako gagamit ng attendance record mula sa ibang taon."
    ].join("\n");
  }

  if (field === "time_in_location") {
    if (!row.time_in) {
      return `May attendance record ka noong ${readable}, pero wala kang naitalang Time In at Time In location.`;
    }

    const location = await getAttendanceLocation(row);

    return [
      "📍 TIME IN LOCATION",
      "",
      `Date: ${readable}`,
      `Time In: ${formatTime(row.time_in)}`,
      `Address: ${location.name}`,
      `GPS: ${location.coordinates || "Unavailable"}`,
      `Google Maps: ${location.mapsUrl || "Unavailable"}`
    ].join("\n");
  }

  const location = field === "all"
    ? await getAttendanceLocation(row)
    : null;

  if (field === "all") {
    const lines = ORDER.map(key =>
      `${LABELS[key]}: ${formatTime(row[key]) || "No record"}`
    );

    const completed = ORDER.filter(key => row[key]).length;

    return [
      `Ito ang attendance record mo noong ${readable}:`,
      "",
      ...lines,
      "",
      `Attendance entries: ${completed} out of 6`,
      "",
      "📍 TIME IN LOCATION",
      `Address: ${location.name}`,
      `GPS: ${location.coordinates || "Unavailable"}`,
      `Google Maps: ${location.mapsUrl || "Unavailable"}`
    ].join("\n");
  }

  if (field === "lunch" || field === "coffee") {
    const keys = field === "lunch"
      ? ["lunch_break_out", "lunch_break_in"]
      : ["coffee_break_out", "coffee_break_in"];

    return [
      `Ito ang ${field === "lunch" ? "Lunch Break" : "Coffee Break"} record mo noong ${readable}:`,
      "",
      `${LABELS[keys[0]]}: ${formatTime(row[keys[0]]) || "No record"}`,
      `${LABELS[keys[1]]}: ${formatTime(row[keys[1]]) || "No record"}`
    ].join("\n");
  }

  if (!row[field]) {
    return `May attendance record ka noong ${readable}, pero walang naitalang ${LABELS[field]} time.`;
  }

  return `Ang ${LABELS[field]} mo noong ${readable} ay ${formatTime(row[field])}.`;
}

// ======================================================
// DATE RANGE ANSWER GENERATOR
// ======================================================

function answerRange(range, rows, field) {
  const records = new Map();

  for (const row of rows) {
    records.set(row.attendance_date, row);
  }

  const output = [];

  let daysWithRecords = 0;
  let daysWithoutRecords = 0;
  let totalEntries = 0;

  output.push("📊 YOUR ATTENDANCE SUMMARY");
  output.push("");
  output.push(`From: ${formatDate(range.start)}`);
  output.push(`To: ${formatDate(range.end)}`);
  output.push(`Period: ${range.days} days`);
  output.push("");
  output.push("================================");

  let current = range.start;

  while (current <= range.end) {
    const row = records.get(current);

    output.push("");
    output.push(`📅 ${formatDate(current)}`);

    if (!row) {
      daysWithoutRecords++;
      output.push("Status: NO RECORD");
      current = addDays(current, 1);
      continue;
    }

    daysWithRecords++;

    const count = ORDER.filter(key => row[key]).length;
    totalEntries += count;

    if (field === "time_in_location") {
      output.push(`Time In: ${formatTime(row.time_in) || "No record"}`);
      output.push(`Location: ${row.time_in ? getLocation(row) : "No Time In recorded"}`);
    } else {
      for (const key of ORDER) {
        output.push(
          `${LABELS[key]}: ${formatTime(row[key]) || "No record"}`
        );
      }

      output.push(`Entries: ${count}/6`);

      // GPS location for each recorded day
      if (row.time_in) {
        output.push("📍 TIME IN LOCATION:");
        output.push(getLocation(row));
      }
    }

    output.push("--------------------------------");

    current = addDays(current, 1);
  }

  output.push("");
  output.push("📈 PERIOD SUMMARY");
  output.push("");
  output.push(`Total days requested: ${range.days}`);
  output.push(`Days with attendance: ${daysWithRecords}`);
  output.push(`Days without attendance: ${daysWithoutRecords}`);
  output.push(`Total attendance entries: ${totalEntries}`);
  output.push("");
  output.push(
    daysWithRecords === 0
      ? "Walang attendance record sa buong requested period."
      : "Ito ang lahat ng records na nakita ko para sa requested period."
  );

  return output.join("\n");
}

// ======================================================
// CONVERSATIONAL RESPONSES
// ======================================================

function conversationalResponse(question) {
  const q = question.toLowerCase()
    .trim()
    .replace(/[!?.,]+$/g, "")
    .replace(/\s+/g, " ");

  const patterns = [
    {
      regex: /\b(ang galing mo|galing mo naman|you are amazing|you're amazing|you are great|you're great|you're so smart|ang talino mo|smart ka|astig mo|husay mo)\b/,
      replies: [
        "Awww! Thank you! 🥰 Nakakatuwa naman marinig 'yan. Nandito lang ako para tumulong sa iyo!",
        "Hehe! Thank you so much! 😊 Masaya akong nakakatulong ako sa iyo.",
        "Wow, thank you! You're making my day! ❤️ Ano pa ang maitutulong ko sa iyo?"
      ]
    },
    {
      regex: /\b(salamat|thank you|thanks|thank u|maraming salamat)\b/,
      replies: [
        "You're very welcome! 😊 Anytime, nandito lang ako.",
        "Walang anuman! Masaya akong nakatulong sa iyo. ❤️",
        "My pleasure! May iba ka pa bang gustong itanong?"
      ]
    },
    {
      regex: /\b(kamusta|kumusta|how are you|how are you doing|kumusta ka)\b/,
      replies: [
        "I'm doing great! 😊 Salamat sa pangangamusta. Ikaw, kumusta naman?",
        "Hello! Okay naman ako at ready akong tumulong. How about you?",
        "Masaya akong makausap ka! Sana maganda ang araw mo ngayon. ❤️"
      ]
    },
    {
      regex: /\b(i love you|love kita|mahal kita|lab kita)\b/,
      replies: [
        "Awww! That's sweet! ❤️ AI assistant mo lang ako, pero lagi akong ready tumulong sa iyo!",
        "Hehe! Thank you! Sending you positive vibes! 🥰"
      ]
    },
    {
      regex: /\b(bored ako|i am bored|im bored|nakakabagot|boring)\b/,
      replies: [
        "Oh! Bored ka ba? 😊 Gusto mo bang magkuwentuhan tayo?",
        "Let's make your day interesting! Pwede tayong mag-usap tungkol sa kahit anong topic."
      ]
    },
    {
      regex: /\b(joke|tell me a joke|patawa|patawanin mo ako|may joke ka)\b/,
      replies: [
        "Bakit hindi naliligaw ang computer? Kasi lagi siyang may Windows! 😂",
        "Anong paboritong subject ng computer? E-DUCATION! 😆",
        "Bakit masipag ang keyboard? Kasi lagi siyang may input! 😂"
      ]
    },
    {
      regex: /\b(sad ako|malungkot ako|i am sad|im sad|feeling down|nalulungkot ako)\b/,
      replies: [
        "I'm sorry na malungkot ang pakiramdam mo. ❤️ Kung gusto mong magkuwento, makikinig ako.",
        "It's okay to have difficult days. Take a little break and be kind to yourself. Nandito lang ako para makinig."
      ]
    },
    {
      regex: /\b(good morning|magandang umaga)\b/,
      replies: [
        "Good morning! ☀️ Sana maging productive at maganda ang araw mo!",
        "Magandang umaga! Ready na ba tayo sa panibagong araw?"
      ]
    },
    {
      regex: /\b(good afternoon|magandang hapon)\b/,
      replies: [
        "Good afternoon! 😊 Kumusta ang trabaho mo ngayon?",
        "Magandang hapon! Sana okay ang takbo ng araw mo."
      ]
    },
    {
      regex: /\b(good evening|magandang gabi)\b/,
      replies: [
        "Good evening! 🌙 Sana naging maayos ang araw mo.",
        "Magandang gabi! May kailangan ka pa bang tulong?"
      ]
    },
    {
      regex: /\b(good night|matutulog na ako|tulog na ako|sleep na ako)\b/,
      replies: [
        "Good night! 🌙 Have a good rest. See you again!",
        "Sweet dreams! Pahinga ka nang mabuti. 😊"
      ]
    },
    {
      regex: /\b(bye|goodbye|paalam|see you)\b/,
      replies: [
        "Bye! 👋 Ingat ka palagi. Nandito lang ako kapag kailangan mo ako.",
        "See you again! Have a wonderful day! ❤️"
      ]
    },
    {
      regex: /\b(hehe|haha|hahaha|lol)\b/,
      replies: [
        "Hehe! 😂 Ang saya naman ng usapan natin!",
        "Haha! 😁 Good vibes lang tayo!"
      ]
    },
    {
      regex: /\b(sino ka|who are you|what is your name|anong pangalan mo)\b/,
      replies: [
        "I'm Esy! Your EASYSTEM AI Assistant. 🤖 I can help you with attendance records and everyday conversations."
      ]
    },
    {
      regex: /\b(ano ang ginagawa mo|what are you doing|anong ginagawa mo)\b/,
      replies: [
        "Nandito lang ako, ready makipag-usap at tumulong sa iyo! 😊 Ikaw, anong ginagawa mo?"
      ]
    },
    {
      regex: /\b(i am tired|im tired|pagod ako|nakakapagod)\b/,
      replies: [
        "Mukhang nakakapagod ang araw mo. Take a short break kung kaya. Don't forget to rest! ❤️",
        "You deserve a little rest too. Sana magkaroon ka ng time para makapagpahinga."
      ]
    }
  ];

  for (const item of patterns) {
    if (item.regex.test(q)) {
      const replies = item.replies;

      return replies[Math.floor(Math.random() * replies.length)];
    }
  }

  return null;
}

// ======================================================
// HELP
// ======================================================

function helpAnswer() {
  return `Hello! I'm Esy, your EASYSTEM attendance assistant. 😊

You can ask me:

📌 ATTENDANCE
• What is my attendance today?
• Show my complete attendance yesterday.
• Buong attendance ko noong December 1-15, 2026?
• Show my attendance from December 1 to December 15, 2026.
• Ipakita ang attendance ko mula December 1 hanggang 15, 2026.

🕒 TIME IN / TIME OUT
• What time did I clock in yesterday?
• What time did I time out last Monday?
• May time in na ba ako ngayon?

🍽️ LUNCH BREAK
• What time did I go to lunch?
• What time did I return from lunch?

☕ COFFEE BREAK
• What time was my CB Out?
• What time did I return from coffee break?

📍 LOCATION
• Where did I time in today?
• Saan ako nag-time in kahapon?
• Show my attendance with location.
• Show my Time In location from December 1-15, 2026.

📅 DATE
• November 1, 2025
• 2026-12-01
• Yesterday
• Last Monday

You can talk to me naturally in English, Filipino, or Taglish.

I'm here to help! ❤️`;
}

// ======================================================
// MAIN VERCEL API
// ======================================================

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");

    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    // AUTHENTICATION

    const authorization = req.headers.authorization || "";

    const token = authorization.startsWith("Bearer ")
      ? authorization.slice(7).trim()
      : "";

    if (!token) {
      return res.status(401).json({
        error: "Kailangan mong mag-login muna."
      });
    }

    // QUESTION

    const question = String(
      req.body?.question || ""
    ).trim();

    if (!question || question.length > 500) {
      return res.status(400).json({
        error: "Maglagay ng tanong na hanggang 500 characters."
      });
    }

    // VERIFY EMPLOYEE

    const user = await getEmployee(token);

    const q = question.toLowerCase().trim();

    // GREETING

    if (
      /^(hi|hello|hey|good morning|good afternoon|good evening|kamusta|kumusta|hello esy|hi esy)[!.? ]*$/i.test(q)
    ) {
      return res.status(200).json({
        answer: "Hello! 😊 I'm Esy, your EASYSTEM assistant. I can help you check your Time In, Time Out, lunch breaks, coffee breaks, attendance history, and Time In location. What would you like to know?"
      });
    }

    // HELP

    if (
      /\b(help|help me|what can you do|ano ang kaya mo|paano kita magagamit|sample questions|examples)\b/.test(q)
    ) {
      return res.status(200).json({
        answer: helpAnswer()
      });
    }

    // CONVERSATION

    const conversation = conversationalResponse(question);

    if (conversation) {
      return res.status(200).json({
        answer: conversation
      });
    }

    // DATE RANGE FIRST
    // Important: do not parse December 1-15 as December 1 only.

    const range = parseDateRange(question);

    const field = findField(question);

    if (range) {
      if (!field) {
        return res.status(200).json({
          answer: `Sure! 😊 Gusto mong tingnan ang attendance mula ${formatDate(range.start)} hanggang ${formatDate(range.end)}. Ipapakita ko ang buong attendance record mo.`
        });
      }

      const rows = await getAttendanceRange(
        token,
        user.id,
        range
      );

      return res.status(200).json({
        answer: answerRange(range, rows, field)
      });
    }

    // SINGLE DATE

    const date = parseDate(question);

    if (!date) {
      return res.status(200).json({
        answer: "Sure! 😊 Anong petsa ang gusto mong tingnan? Halimbawa: kahapon, today, November 1, 2025, last Monday, o December 1-15, 2026."
      });
    }

    if (!field) {
      return res.status(200).json({
        answer: `Okay! Gusto mong tingnan ang attendance mo noong ${formatDate(date)}. Alin dito ang gusto mong malaman: Time In, Time Out, LB Out, LB In, CB Out, CB In, Time In Location, o buong attendance record?`
      });
    }

    // FETCH EXACT DATE AND EXACT EMPLOYEE

    const row = await getAttendance(
      token,
      user.id,
      date
    );

    // ANSWER

    const answer = await answerFor(
      date,
      field,
      row
    );

    return res.status(200).json({
      answer
    });

  } catch (err) {
    console.error("Esy error:", err);

    return res.status(500).json({
      error: err.message || "May nangyaring error sa Esy."
    });
  }
};
