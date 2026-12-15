
// ============================================================
// EASYSTEM - ESY AI ATTENDANCE ASSISTANT
// Vercel Serverless Function
//
// Features:
// 1. Natural AI conversations using OpenAI Responses API
// 2. English, Filipino and Taglish
// 3. Conversation history
// 4. Exact-year attendance lookup
// 5. Time In / Time Out / Break records
// 6. Time In GPS location and reverse geocoding
// 7. Supabase employee session authentication
// 8. Employee-only attendance access through RLS
//
// SECURITY:
// Never use the Supabase service-role key here.
// ============================================================

const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  "https://oaorsmayfosxrfahkxgi.supabase.co";

const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  "sb_publishable_Vx0EZwKgcNMQNLpmb6RtKw_wpwZ15Bz";

const OPENAI_API_KEY = process.env.OPENAI_API_KEY || "";
const OPENAI_MODEL =
  process.env.OPENAI_MODEL || "gpt-6.3-astra";

const TIME_ZONE = "Asia/Manila";

// ============================================================
// ATTENDANCE FIELDS
// ============================================================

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
    "nag time-in", "oras ng pasok",
    "oras ng pagpasok", "oras pumasok",
    "pumasok", "pasok", "pagpasok",
    "what time did i arrive",
    "what time did i start",
    "when did i start work",
    "when did i clock in",
    "when did i check in"
  ],

  time_out: [
    "time_out", "time out", "clock out", "clock-out",
    "check out", "check-out", "finish work",
    "finished work", "end work",
    "end of shift", "departure time",
    "nag-time out", "nag time out",
    "oras ng uwi", "oras umuwi",
    "uwi", "umuwi", "natapos magtrabaho",
    "what time did i leave",
    "what time did i finish",
    "when did i clock out",
    "when did i time out",
    "when did i leave work"
  ],

  lunch_break_out: [
    "lunch_break_out", "lunch break out",
    "lunch out", "lb out", "lb-out", "lbo",
    "start lunch", "started lunch",
    "lunch break started", "go to lunch",
    "went to lunch", "oras ng lunch out",
    "oras ng lb out", "nag-lb out",
    "nag lb out", "nag-lunch out",
    "what time did i go to lunch",
    "when did i start lunch"
  ],

  lunch_break_in: [
    "lunch_break_in", "lunch break in",
    "lunch in", "lb in", "lb-in", "lbi",
    "return from lunch", "returned from lunch",
    "back from lunch", "balik galing lunch",
    "bumalik sa lunch", "oras ng lb in",
    "nag-lb in", "nag lb in", "nag-lunch in",
    "what time did i return from lunch",
    "when did i come back from lunch"
  ],

  coffee_break_out: [
    "coffee_break_out", "coffee break out",
    "coffee out", "cb out", "cb-out", "cbo",
    "start coffee break", "started coffee break",
    "coffee break started", "oras ng cb out",
    "nag-cb out", "nag cb out",
    "nag-coffee break",
    "what time did i start my coffee break"
  ],

  coffee_break_in: [
    "coffee_break_in", "coffee break in",
    "coffee in", "cb in", "cb-in", "cbi",
    "return from coffee break",
    "back from coffee break",
    "balik galing coffee break",
    "oras ng cb in", "nag-cb in",
    "nag cb in", "bumalik galing kape",
    "what time did i return from coffee break"
  ]
};

// ============================================================
// DATE HELPERS
// ============================================================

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

function dateToISO(date) {
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0")
  ].join("-");
}

function addDays(isoDate, amount) {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + amount);
  return dateToISO(d);
}

function validDate(year, month, day) {
  const d = new Date(Date.UTC(year, month - 1, day));

  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() + 1 !== month ||
    d.getUTCDate() !== day
  ) {
    return null;
  }

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseDate(question) {
  const q = question.toLowerCase();
  const today = getManilaToday();

  if (/\b(today|tonight|ngayon|ngayong araw)\b/.test(q)) {
    return today;
  }

  if (/\b(yesterday|kahapon|nakaraang araw)\b/.test(q)) {
    return addDays(today, -1);
  }

  if (/\b(day before yesterday|two days ago|dalawang araw na ang nakalipas)\b/.test(q)) {
    return addDays(today, -2);
  }

  if (/\b(tomorrow|bukas)\b/.test(q)) {
    return addDays(today, 1);
  }

  // YYYY-MM-DD
  let m = q.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);

  if (m) {
    return validDate(+m[1], +m[2], +m[3]);
  }

  // MM/DD/YYYY
  m = q.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);

  if (m) {
    return validDate(+m[3], +m[1], +m[2]);
  }

  // November 1, 2025 / Nov 1, 2025 / November 1
  m = q.match(
    /\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/
  );

  if (m) {
    const month = MONTHS[m[1]];
    const day = Number(m[2]);

    let year = m[3]
      ? Number(m[3])
      : Number(today.slice(0, 4));

    if (!m[3] && month > Number(today.slice(5, 7))) {
      year--;
    }

    return validDate(year, month, day);
  }

  // 1 November 2025 / 1 Nov
  m = q.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)(?:\s+(\d{4}))?\b/
  );

  if (m) {
    const day = Number(m[1]);
    const month = MONTHS[m[2]];

    let year = m[3]
      ? Number(m[3])
      : Number(today.slice(0, 4));

    if (!m[3] && month > Number(today.slice(5, 7))) {
      year--;
    }

    return validDate(year, month, day);
  }

  // Weekdays
  const weekdays = {
    sunday: 0, sun: 0, linggo: 0,
    monday: 1, mon: 1, lunes: 1,
    tuesday: 2, tue: 2, tues: 2, martes: 2,
    wednesday: 3, wed: 3, miyerkules: 3,
    thursday: 4, thu: 4, thur: 4, huwebes: 4,
    friday: 5, fri: 5, biyernes: 5,
    saturday: 6, sat: 6, sabado: 6
  };

  const dayMatch = q.match(
    /\b(last|previous|nakaraang|noong nakaraang)\s+(sunday|sun|linggo|monday|mon|lunes|tuesday|tue|martes|wednesday|wed|miyerkules|thursday|thu|huwebes|friday|fri|biyernes|saturday|sat|sabado)\b/
  );

  if (dayMatch) {
    const target = weekdays[dayMatch[2]];
    const current = new Date(`${today}T12:00:00Z`).getUTCDay();

    let difference = (current - target + 7) % 7;

    if (difference === 0) difference = 7;

    return addDays(today, -difference);
  }

  return null;
}

// ============================================================
// FIELD DETECTION
// ============================================================

function findField(question) {
  const q = question.toLowerCase();

  // Location must be checked before general time-in matching.
  if (
    /\b(location|place|address|gps|coordinates|map)\b/.test(q) &&
    /\b(time[\s-]*in|clock[\s-]*in|pumasok|pagpasok|attendance|record|location)\b/.test(q)
  ) {
    return "time_in_location";
  }

  if (
    /\b(saan|nasaan|where)\b/.test(q) &&
    /\b(time[\s-]*in|clock[\s-]*in|pumasok|pagpasok)\b/.test(q)
  ) {
    return "time_in_location";
  }

  const entries = Object.entries(FIELDS).sort(
    (a, b) =>
      Math.max(...b[1].map(x => x.length)) -
      Math.max(...a[1].map(x => x.length))
  );

  for (const [field, terms] of entries) {
    if (terms.some(term => q.includes(term))) {
      return field;
    }
  }

  if (/\b(lunch|tanghalian|pananghalian)\b/.test(q)) {
    if (/\b(return|balik|bumalik|in)\b/.test(q)) {
      return "lunch_break_in";
    }

    if (/\b(out|start|simula|alis)\b/.test(q)) {
      return "lunch_break_out";
    }

    return "lunch";
  }

  if (/\b(coffee break|coffee|kape)\b/.test(q)) {
    if (/\b(return|balik|bumalik|in)\b/.test(q)) {
      return "coffee_break_in";
    }

    if (/\b(out|start|simula|alis)\b/.test(q)) {
      return "coffee_break_out";
    }

    return "coffee";
  }

  if (
    /\b(attendance|records|record|dtr|timesheet|time records|complete|all my times|buong attendance|lahat ng oras|lahat ng record|buong record|kumpleto)\b/.test(q)
  ) {
    return "all";
  }

  return null;
}

// ============================================================
// ATTENDANCE INTENT DETECTION
// ============================================================

function isAttendanceQuestion(question) {
  const q = question.toLowerCase();

  return Boolean(findField(q)) ||
    /\b(attendance|timesheet|dtr|my records|work hours|time records|show my|check my|tingnan ang attendance|ipakita ang attendance|oras ng pasok|oras ng uwi)\b/.test(q) ||
    /\b(saan|nasaan|where)\b.*\b(pumasok|pagpasok|time|attendance)\b/.test(q);
}

// ============================================================
// TIME AND DATE FORMATTING
// ============================================================

function formatTime(value) {
  if (!value) return null;

  const s = String(value);

  let date;

  if (s.includes("T")) {
    date = new Date(s);
  } else {
    const match = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);

    if (!match) return s;

    date = new Date();
    date.setHours(
      Number(match[1]),
      Number(match[2]),
      Number(match[3] || 0),
      0
    );
  }

  if (Number.isNaN(date.getTime())) return s;

  return date.toLocaleTimeString("en-PH", {
    timeZone: TIME_ZONE,
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  });
}

function formatDate(date) {
  return new Date(`${date}T00:00:00+08:00`).toLocaleDateString(
    "en-PH",
    {
      timeZone: TIME_ZONE,
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric"
    }
  );
}

// ============================================================
// SUPABASE AUTHENTICATION
// ============================================================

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
    throw new Error(
      "Hindi ma-verify ang login session. Mag-login ulit."
    );
  }

  return response.json();
}

// ============================================================
// SUPABASE ATTENDANCE LOOKUP
// ============================================================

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

    // Exact date including exact year.
    attendance_date: `eq.${date}`,

    limit: "1"
  });

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/attendance?${params}`,
    {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`
      }
    }
  );

  const body = await response.json();

  if (!response.ok) {
    throw new Error(
      body.message ||
      "Hindi mabasa ang attendance. Suriin ang Supabase RLS policy."
    );
  }

  return Array.isArray(body)
    ? body[0] || null
    : null;
}

// ============================================================
// GPS REVERSE GEOCODING
// ============================================================

async function getReadableLocation(latitude, longitude) {
  if (
    latitude === null ||
    longitude === null ||
    latitude === undefined ||
    longitude === undefined
  ) {
    return null;
  }

  const lat = Number(latitude);
  const lon = Number(longitude);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 || lat > 90 ||
    lon < -180 || lon > 180
  ) {
    return null;
  }

  const url = new URL(
    "https://nominatim.openstreetmap.org/reverse"
  );

  url.search = new URLSearchParams({
    format: "jsonv2",
    lat: String(lat),
    lon: String(lon),
    zoom: "18",
    addressdetails: "1"
  }).toString();

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "EASYSTEM-EsyAttendanceAssistant/1.0",
        "Accept": "application/json"
      },
      signal: AbortSignal.timeout(7000)
    });

    if (!response.ok) return null;

    const data = await response.json();

    return {
      address: data.display_name || null,
      maps_url:
        `https://www.google.com/maps?q=${lat},${lon}`,
      latitude: lat,
      longitude: lon
    };

  } catch (error) {
    console.error("Location lookup error:", error.message);
    return {
      address: null,
      maps_url: `https://www.google.com/maps?q=${lat},${lon}`,
      latitude: lat,
      longitude: lon
    };
  }
}

// ============================================================
// ATTENDANCE ANSWER GENERATOR
// ============================================================

async function answerFor(date, field, row) {
  const readable = formatDate(date);

  if (!row) {
    return `Wala akong nakitang attendance record mo noong ${readable}.

Hinahanap ko ang eksaktong petsang ${date} sa database. Walang nahanap na saved attendance record para sa petsang iyon. 😊`;
  }

  if (field === "time_in_location") {
    if (!row.latitude || !row.longitude) {
      return `May attendance record ka noong ${readable}, pero walang GPS coordinates na naka-save sa Time In mo. Hindi ko matukoy ang eksaktong location dahil walang naitalang coordinates.`;
    }

    const location = await getReadableLocation(
      row.latitude,
      row.longitude
    );

    const time = formatTime(row.time_in);

    return [
      `Ito ang Time In location mo noong ${readable}:`,
      "",
      `Time In: ${time || "No record"}`,
      `Location: ${location?.address || "Hindi ma-convert sa address ang GPS coordinates."}`,
      "",
      `Coordinates: ${row.latitude}, ${row.longitude}`,
      "",
      `Google Maps: ${location.maps_url}`
    ].join("\n");
  }

  if (field === "all") {
    const lines = ORDER.map(key =>
      `${LABELS[key]}: ${formatTime(row[key]) || "No record"}`
    );

    const completed = ORDER.filter(key => row[key]).length;

    let locationText = "";

    if (row.latitude != null && row.longitude != null) {
      const location = await getReadableLocation(
        row.latitude,
        row.longitude
      );

      locationText = [
        "",
        "TIME IN LOCATION:",
        location?.address || "GPS coordinates saved.",
        `Coordinates: ${row.latitude}, ${row.longitude}`,
        `Google Maps: ${location.maps_url}`
      ].join("\n");
    } else {
      locationText = "\nTime In Location: No GPS record";
    }

    return [
      `Sure! Ito ang attendance record mo noong ${readable}:`,
      "",
      ...lines,
      "",
      `Attendance entries recorded: ${completed} out of 6.`,
      completed === 6
        ? "Complete ang lahat ng attendance entries mo."
        : "May ilang attendance entries na walang record.",
      locationText
    ].join("\n");
  }

  if (field === "lunch" || field === "coffee") {
    const keys = field === "lunch"
      ? ["lunch_break_out", "lunch_break_in"]
      : ["coffee_break_out", "coffee_break_in"];

    const label = field === "lunch"
      ? "Lunch Break"
      : "Coffee Break";

    return [
      `Ito ang ${label} record mo noong ${readable}:`,
      `${LABELS[keys[0]]}: ${formatTime(row[keys[0]]) || "No record"}`,
      `${LABELS[keys[1]]}: ${formatTime(row[keys[1]]) || "No record"}`
    ].join("\n");
  }

  const value = row[field];

  if (!value) {
    return `May attendance record ka noong ${readable}, pero walang naitalang ${LABELS[field]} time.`;
  }

  return `Ang ${LABELS[field]} mo noong ${readable} ay ${formatTime(value)}.`;
}

// ============================================================
// OPENAI NATURAL CONVERSATION
// ============================================================

async function askEsyAI(question, history = []) {
  if (!OPENAI_API_KEY) {
    throw new Error(
      "Hindi pa naka-configure ang OpenAI API key. Idagdag ang OPENAI_API_KEY sa Vercel Environment Variables."
    );
  }

  const safeHistory = Array.isArray(history)
    ? history
        .filter(message =>
          message &&
          ["user", "assistant"].includes(message.role) &&
          typeof message.content === "string"
        )
        .slice(-10)
        .map(message => ({
          role: message.role,
          content: message.content.slice(0, 1500)
        }))
    : [];

  const input = [
    ...safeHistory,
    {
      role: "user",
      content: question
    }
  ];

  const instructions = `
You are Esy, the friendly AI assistant of EASYSTEM.

PERSONALITY:
- Talk naturally and warmly.
- Be friendly, cheerful, respectful and approachable.
- Understand natural conversations.
- Speak Filipino, English or Taglish based on the user's language.
- Respond to compliments naturally.
- Respond to jokes and tell jokes when requested.
- You may discuss everyday topics.
- Ask meaningful follow-up questions when appropriate.
- Understand the context of previous messages.
- Avoid robotic and repetitive responses.
- Keep casual replies concise.
- Use emojis naturally but not excessively.

IMPORTANT:
The user may talk about work, family, daily experiences,
technology, hobbies, feelings and other normal subjects.

Do not force every conversation to become an attendance question.

ATTENDANCE SECURITY:
- You do not have direct access to Supabase in this AI function.
- Never invent the employee's attendance records.
- Never invent GPS coordinates or location.
- Attendance information must come from the attendance
  lookup function in the application.
- If asked to check attendance, explain that you can
  check it through the EASYSTEM attendance feature.
- Never claim you have accessed a database when you have not.

IDENTITY:
Your name is Esy.
You are an AI assistant, not a human.
You are part of EASYSTEM Attendance System.
`;

  const response = await fetch(
    "https://api.openai.com/v1/responses",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        instructions,
        input,
        max_output_tokens: 500
      }),
      signal: AbortSignal.timeout(30000)
    }
  );

  const data = await response.json();

  if (!response.ok) {
    console.error("OpenAI error:", data);

    throw new Error(
      data.error?.message ||
      "Hindi muna makasagot si Esy. Please try again."
    );
  }

  const answer = (data.output || [])
    .filter(item => item.type === "message")
    .flatMap(item => item.content || [])
    .filter(item => item.type === "output_text")
    .map(item => item.text)
    .join("\n")
    .trim();

  if (!answer) {
    throw new Error(
      "Walang response na natanggap mula sa Esy AI."
    );
  }

  return answer;
}

// ============================================================
// HELP MESSAGE
// ============================================================

function helpAnswer() {
  return `Hello! I'm Esy, your EASYSTEM assistant. 😊

You can talk to me naturally or ask:

ATTENDANCE:
• What is my attendance today?
• Show my attendance yesterday.
• Show my attendance on November 1, 2025.
• Ipakita ang buong attendance ko.

TIME:
• What time did I clock in?
• What time did I clock out yesterday?
• Anong oras ako nag-LB Out?
• What time did I return from lunch?

LOCATION:
• Where did I time in yesterday?
• Saan ako nag-time in noong December 2, 2026?
• Show my Time In location.

CONVERSATION:
• Kumusta ka, Esy?
• Ang galing mo naman!
• May joke ka?
• Pagod ako sa trabaho.
• Tell me something interesting.

You can speak to me in English, Filipino or Taglish.

I'm here to help! ❤️`;
}

// ============================================================
// MAIN VERCEL API
// ============================================================

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  res.setHeader(
    "X-Content-Type-Options",
    "nosniff"
  );

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");

    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    // --------------------------------------------------------
    // AUTHENTICATION
    // --------------------------------------------------------

    const authorization =
      req.headers.authorization || "";

    const token = authorization.startsWith("Bearer ")
      ? authorization.slice(7).trim()
      : "";

    if (!token) {
      return res.status(401).json({
        error: "Kailangan mong mag-login muna."
      });
    }

    const question = String(
      req.body?.question || ""
    ).trim();

    if (!question || question.length > 500) {
      return res.status(400).json({
        error: "Maglagay ng tanong na hanggang 500 characters."
      });
    }

    // Verify logged-in Supabase employee.
    const user = await getEmployee(token);

    const q = question.toLowerCase().trim();

    // --------------------------------------------------------
    // GREETINGS
    // --------------------------------------------------------

    if (
      /^(hi|hello|hey|good morning|good afternoon|good evening|kamusta|kumusta|hello esy|hi esy)[!.? ]*$/i.test(q)
    ) {
      return res.status(200).json({
        answer: "Hello! 😊 I'm Esy, your EASYSTEM assistant. Kumusta ka today? Ano ang maitutulong ko sa iyo?",
        type: "conversation"
      });
    }

    // --------------------------------------------------------
    // HELP
    // --------------------------------------------------------

    if (
      /\b(help|what can you do|ano ang kaya mo|paano kita magagamit|sample questions|examples)\b/.test(q)
    ) {
      return res.status(200).json({
        answer: helpAnswer(),
        type: "help"
      });
    }

    // --------------------------------------------------------
    // ATTENDANCE ROUTING
    // --------------------------------------------------------

    const attendanceIntent =
      isAttendanceQuestion(question);

    const date = parseDate(question);
    const field = findField(question);

    if (attendanceIntent) {

      if (!date) {
        return res.status(200).json({
          answer: "Sure! 😊 Anong petsa ang gusto mong tingnan? Halimbawa: kahapon, today, November 1, 2025, o last Monday.",
          type: "attendance"
        });
      }

      if (!field) {
        return res.status(200).json({
          answer: `Okay! Gusto mong tingnan ang attendance mo noong ${formatDate(date)}.

Alin dito ang gusto mong malaman?

• Time In
• Time Out
• LB Out
• LB In
• CB Out
• CB In
• Time In Location
• Buong attendance record`,
          type: "attendance"
        });
      }

      // Only logged-in employee's own records.
      const row = await getAttendance(
        token,
        user.id,
        date
      );

      const answer = await answerFor(
        date,
        field,
        row
      );

      return res.status(200).json({
        answer,
        type: "attendance",
        date
      });
    }

    // --------------------------------------------------------
    // NATURAL AI CONVERSATION
    // --------------------------------------------------------

    const history = req.body?.history || [];

    const answer = await askEsyAI(
      question,
      history
    );

    return res.status(200).json({
      answer,
      type: "conversation"
    });

  } catch (err) {
    console.error("Esy server error:", err);

    return res.status(
      err.name === "AbortError" ||
      err.name === "TimeoutError" ? 504 : 500
    ).json({
      error: err.message ||
        "May nangyaring error sa Esy."
    });
  }
};
