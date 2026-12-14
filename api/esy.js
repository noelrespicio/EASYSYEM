
// EASYSTEM - ESY ATTENDANCE ASSISTANT
// Vercel Serverless Function
// Uses the logged-in employee's Supabase session.
// Never uses the Supabase service-role key.

const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  "https://oaorsmayfosxrfahkxgi.supabase.co";

const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  "sb_publishable_Vx0EZwKgcNMQNLpmb6RtKw_wpwZ15Bz";

const TIME_ZONE = "Asia/Manila";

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
    "anong oras ako dumating",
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
    "lunch out", "lb out", "lb-out",
    "lbo", "start lunch", "started lunch",
    "lunch break started", "go to lunch",
    "went to lunch", "oras ng lunch out",
    "oras ng lb out", "nag-lb out",
    "nag lb out", "nag-lunch out",
    "anong oras ako nag-lunch",
    "what time did i go to lunch",
    "when did i start lunch",
    "when was my lunch out"
  ],

  lunch_break_in: [
    "lunch_break_in", "lunch break in",
    "lunch in", "lb in", "lb-in",
    "lbi", "return from lunch",
    "returned from lunch", "back from lunch",
    "balik galing lunch", "bumalik sa lunch",
    "oras ng lb in", "nag-lb in",
    "nag lb in", "nag-lunch in",
    "anong oras ako bumalik galing lunch",
    "what time did i return from lunch",
    "when did i come back from lunch"
  ],

  coffee_break_out: [
    "coffee_break_out", "coffee break out",
    "coffee out", "cb out", "cb-out",
    "cbo", "start coffee break",
    "started coffee break", "coffee break started",
    "oras ng cb out", "nag-cb out",
    "nag cb out", "nag-coffee break",
    "what time did i start my coffee break",
    "when did i go on coffee break"
  ],

  coffee_break_in: [
    "coffee_break_in", "coffee break in",
    "coffee in", "cb in", "cb-in",
    "cbi", "return from coffee break",
    "back from coffee break",
    "balik galing coffee break",
    "oras ng cb in", "nag-cb in",
    "nag cb in", "bumalik galing kape",
    "what time did i return from coffee break",
    "when did i come back from coffee break"
  ]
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

// ------------------------------
// DATE HELPERS
// ------------------------------

function getManilaToday() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const get = type => parts.find(p => p.type === type).value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

function dateToISO(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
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

  if (/\b(today|tonight|ngayon|ngayong araw|today ko)\b/.test(q)) {
    return today;
  }

  if (/\b(yesterday|kahapon|nakaraang araw)\b/.test(q)) {
    return addDays(today, -1);
  }

  if (/\b(day before yesterday|two days ago|dalawang araw na ang nakalipas|noong isang araw pa)\b/.test(q)) {
    return addDays(today, -2);
  }

  if (/\b(tomorrow|bukas)\b/.test(q)) {
    return addDays(today, 1);
  }

  // ISO date: 2026-11-01
  let m = q.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);

  if (m) {
    return validDate(+m[1], +m[2], +m[3]);
  }

  // Numeric date: MM/DD/YYYY
  m = q.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);

  if (m) {
    return validDate(+m[3], +m[1], +m[2]);
  }

  // November 1, 2026 / Nov 1
  m = q.match(
    /\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/
  );

  if (m) {
    const month = MONTHS[m[1]];
    const day = +m[2];
    let year = m[3] ? +m[3] : +today.slice(0, 4);

    if (!m[3] && month > +today.slice(5, 7)) {
      year--;
    }

    return validDate(year, month, day);
  }

  // 1 November 2026 / 1 Nov
  m = q.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)(?:\s+(\d{4}))?\b/
  );

  if (m) {
    const day = +m[1];
    const month = MONTHS[m[2]];
    let year = m[3] ? +m[3] : +today.slice(0, 4);

    if (!m[3] && month > +today.slice(5, 7)) {
      year--;
    }

    return validDate(year, month, day);
  }

  // Last weekday / nakaraang weekday
  const weekdays = {
    sunday: 0, sun: 0, linggo: 0,
    monday: 1, mon: 1, lunes: 1,
    tuesday: 2, tue: 2, tues: 2, martes: 2,
    wednesday: 3, wed: 3, miyerkules: 3,
    thursday: 4, thu: 4, thur: 4, thurs: 4, huwebes: 4,
    friday: 5, fri: 5, biyernes: 5,
    saturday: 6, sat: 6, sabado: 6
  };

  const dayMatch = q.match(
    /\b(last|previous|nakaraang|noong nakaraang|noong)\s+(sunday|sun|linggo|monday|mon|lunes|tuesday|tue|martes|wednesday|wed|miyerkules|thursday|thu|huwebes|friday|fri|biyernes|saturday|sat|sabado)\b/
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

// ------------------------------
// QUESTION DETECTION
// ------------------------------

function findField(question) {
  const q = question.toLowerCase();

  // Sort longer phrases first to avoid matching a partial phrase.
  const entries = Object.entries(FIELDS).sort((a, b) => {
    const maxA = Math.max(...a[1].map(x => x.length));
    const maxB = Math.max(...b[1].map(x => x.length));
    return maxB - maxA;
  });

  for (const [field, terms] of entries) {
    if (terms.some(term => q.includes(term))) {
      return field;
    }
  }

  // General lunch question
  if (/\b(lunch|tanghalian|pananghalian)\b/.test(q)) {
    if (/\b(return|balik|bumalik|in)\b/.test(q)) {
      return "lunch_break_in";
    }

    if (/\b(out|start|simula|alis)\b/.test(q)) {
      return "lunch_break_out";
    }

    return "lunch";
  }

  // General coffee question
  if (/\b(coffee break|coffee|kape)\b/.test(q)) {
    if (/\b(return|balik|bumalik|in)\b/.test(q)) {
      return "coffee_break_in";
    }

    if (/\b(out|start|simula|alis)\b/.test(q)) {
      return "coffee_break_out";
    }

    return "coffee";
  }

  // Full attendance
  if (
    /\b(attendance|records|record|dtr|timesheet|time records)\b/.test(q) ||
    /\b(complete|all my times|buong attendance|lahat ng oras|lahat ng record|buong record|kumpleto)\b/.test(q) ||
    /\b(show|display|view|check|tingnan|pakita|ipakita)\b/.test(q)
  ) {
    return "all";
  }

  return null;
}

// ------------------------------
// TIME FORMATTING
// ------------------------------

function formatTime(value) {
  if (!value) return null;

  const s = String(value);

  const time = s.includes("T")
    ? s.split("T")[1].slice(0, 8)
    : s.slice(0, 8);

  const parts = time.split(":").map(Number);

  if (parts.length < 2 || parts.some(Number.isNaN)) {
    return s;
  }

  const [hour, minute, second = 0] = parts;

  const d = new Date();
  d.setHours(hour, minute, second, 0);

  return d.toLocaleTimeString("en-PH", {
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

// ------------------------------
// SUPABASE AUTHENTICATION
// ------------------------------

async function getEmployee(token) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`
    }
  });

  if (!response.ok) {
    throw new Error("Hindi ma-verify ang login session. Mag-login ulit.");
  }

  return response.json();
}

// ------------------------------
// SUPABASE ATTENDANCE
// ------------------------------

async function getAttendance(token, userId, date) {
  const params = new URLSearchParams({
    select: "attendance_date,time_in,lunch_break_out,lunch_break_in,coffee_break_out,coffee_break_in,time_out",
    user_id: `eq.${userId}`,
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
      body.message || "Hindi mabasa ang attendance. Suriin ang Supabase RLS policy."
    );
  }

  return Array.isArray(body) ? body[0] || null : null;
}

// ------------------------------
// ANSWER GENERATOR
// ------------------------------

function answerFor(date, field, row) {
  const readable = formatDate(date);

  if (!row) {
    return `Wala akong nakitang attendance record mo noong ${readable}. Maaaring wala kang na-save na attendance sa araw na iyon.`;
  }

  if (field === "all") {
    const lines = ORDER.map(key => {
      return `${LABELS[key]}: ${formatTime(row[key]) || "No record"}`;
    });

    const completed = ORDER.filter(key => row[key]).length;

    return [
      `Sure! Ito ang attendance record mo noong ${readable}:`,
      "",
      ...lines,
      "",
      `Attendance entries recorded: ${completed} out of 6.`,
      completed === 6
        ? "Complete ang lahat ng attendance entries mo."
        : "May ilang attendance entries na walang record."
    ].join("\n");
  }

  if (field === "lunch" || field === "coffee") {
    const keys = field === "lunch"
      ? ["lunch_break_out", "lunch_break_in"]
      : ["coffee_break_out", "coffee_break_in"];

    const label = field === "lunch" ? "Lunch Break" : "Coffee Break";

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
        "Oh! Bored ka ba? 😊 Gusto mo bang magkuwentuhan tayo o may gusto kang itanong?",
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
      regex: /\b(bye|goodbye|paalam|see you|alright bye)\b/,
      replies: [
        "Bye! 👋 Ingat ka palagi. Nandito lang ako kapag kailangan mo ako.",
        "See you again! Have a wonderful day! ❤️"
      ]
    },
    {
      regex: /\b(hehe|haha|hahaha|lol|😂)\b/,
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

// ------------------------------
// CONVERSATIONAL HELP
// ------------------------------

function helpAnswer() {
  return `Hello! I'm Esy, your EASYSTEM attendance assistant. 😊

You can ask me questions like:

📌 ATTENDANCE
• What is my attendance today?
• Ipakita ang buong attendance ko kahapon.
• Show my attendance on November 1, 2026.

🕒 TIME IN / TIME OUT
• What time did I clock in yesterday?
• Anong oras ako pumasok noong November 1?
• What time did I time out last Monday?
• May time in na ba ako ngayon?

🍽️ LUNCH BREAK
• What time did I go to lunch?
• Anong oras ako nag-LB Out?
• What time did I return from lunch?
• Ipakita ang lunch break ko kahapon.

☕ COFFEE BREAK
• What time was my CB Out?
• Anong oras ako nag-CB In?
• Ipakita ang coffee break records ko.

📅 DATE QUESTIONS
• What was my time in on November 1, 2026?
• Anong oras ako nag-time out noong 11/01/2026?
• What was my attendance last Monday?

Just ask me naturally in English, Filipino, or Taglish. I'm here to help!`;
}

// ------------------------------
// MAIN VERCEL API
// ------------------------------

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");

    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const authorization = req.headers.authorization || "";

    const token = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : "";

    if (!token) {
      return res.status(401).json({
        error: "Kailangan mong mag-login muna."
      });
    }

    const question = String(req.body?.question || "").trim();

    if (!question || question.length > 500) {
      return res.status(400).json({
        error: "Maglagay ng tanong na hanggang 500 characters."
      });
    }

    // Verify the employee session.
    const user = await getEmployee(token);

    const q = question.toLowerCase();

    // Greetings and general attendance help.
    if (
      /^(hi|hello|hey|good morning|good afternoon|good evening|kamusta|kumusta|hello esy|hi esy)[!.? ]*$/i.test(q)
    ) {
      return res.status(200).json({
        answer: "Hello! 😊 I'm Esy, your EASYSTEM assistant. I can help you check your Time In, Time Out, lunch breaks, coffee breaks, and attendance history. What would you like to know?"
      });
    }

    if (
      /\b(help|help me|what can you do|ano ang kaya mo|paano kita magagamit|sample questions|examples)\b/.test(q)
    ) {
      return res.status(200).json({
        answer: helpAnswer()
      });
    }

    if (/\b(thank you|thanks|salamat|thank u)\b/.test(q)) {
      return res.status(200).json({
        answer: "You're welcome! 😊 I'm always happy to help you with your EASYSTEM attendance. May iba ka pa bang gustong i-check?"
      });
    }

    // Detect date and attendance field.
    const date = parseDate(question);
    const field = findField(question);

    if (!date) {
      return res.status(200).json({
        answer: "Sure! 😊 Anong petsa ang gusto mong tingnan? Halimbawa: kahapon, today, o last Monday."
      });
    }

    if (!field) {
      return res.status(200).json({
        answer: `Okay! Gusto mong tingnan ang attendance mo noong ${formatDate(date)}. Alin dito ang gusto mong malaman: Time In, Time Out, LB Out, LB In, CB Out, CB In, o buong attendance record?`
      });
    }

    // Retrieve only the logged-in employee's record.
    const row = await getAttendance(token, user.id, date);

    const answer = answerFor(date, field, row);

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
