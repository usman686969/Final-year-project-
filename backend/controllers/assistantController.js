const asyncHandler = require("express-async-handler");
const Job = require("../models/Job");
const Company = require("../models/Company");
const User = require("../models/User");
const { SKILL_TAXONOMY, scoreApplicant, skillRegex } = require("../utils/resumeAnalyzer");
const { getCurrentResume } = require("../utils/resumeStore");
// User-typed text ends up inside a RegExp below; escapeRegex makes sure
// something like "C++ developer" is searched literally instead of throwing.
// CATEGORY_PATTERNS is shared with the public job search (?category=).
const { escapeRegex, CATEGORY_PATTERNS } = require("../utils/text");

// Pakistani cities first since the platform is focused on the Pakistan job
// market, plus a handful of major international hubs for completeness.
const COMMON_LOCATIONS = [
  "lahore", "karachi", "islamabad", "rawalpindi", "faisalabad", "multan",
  "bahawalpur", "peshawar", "sialkot", "gujranwala", "hyderabad", "quetta",
  "sargodha", "sukkur",
  "new york", "san francisco", "los angeles", "chicago", "austin", "seattle",
  "boston", "london", "dubai", "toronto", "berlin", "singapore",
];

// "Remote" is handled separately below since it can show up as either a
// job's location or its job type - treating it as a single, flexible
// signal instead of two ANDed filters is what fixes empty results for it.
const REMOTE_PATTERN = /\bremote\b|work from home|\bwfh\b/i;

const JOB_TYPE_PATTERNS = [
  { label: "Full-time", pattern: /full[\s-]?time/i },
  { label: "Part-time", pattern: /part[\s-]?time/i },
  { label: "Internship", pattern: /intern(ship)?/i },
  { label: "Contract", pattern: /contract/i },
];

const EXPERIENCE_PATTERNS = [
  { label: "Entry Level", pattern: /entry[\s-]?level|junior|fresh(er|ers)?|graduate/i },
  { label: "Mid-Senior", pattern: /mid[\s-]?senior|senior|experienced/i },
  { label: "Director/VP", pattern: /director|vp|head of|lead\b/i },
];

// Small-talk and "what can this thing even do" questions shouldn't be
// treated as a failed job search - they get their own friendly reply.
const GREETING_PATTERN = /^\s*(hi|hey|hello|salam|assalam[\s-]?o[\s-]?alaikum|yo)\b/i;
const HELP_PATTERN = /what can you do|how (do|can) (i|you) use|your capabilities|^help\s*$/i;
const STATS_PATTERN = /how many (jobs|roles|openings|companies|recruiters)|total (jobs|roles|openings|companies)|(jobs|companies) (are there|do you have|on (the|this) (site|platform|website))/i;

// Users often type in a mix of English and Roman Urdu ("meri cv", "mera
// resume") - these three patterns are phrased to catch both so the
// assistant still behaves sensibly for that kind of message.
// "use my CV/resume/profile/skills" - pull the signed-in seeker's own
// skills instead of (or alongside) whatever skills were typed.
const USE_PROFILE_PATTERN = /\bmy (cv|resume|profile|skills)\b|\bmeri (cv|resume)\b|\bmera (resume|profile)\b|\bmere skills\b/i;
// "as many as possible" / "maximum" / "zyada se zyada" - raise the result
// limit instead of the default handful.
const MAX_RESULTS_PATTERN = /\b(maximum|max|as many|all (the )?jobs|every job)\b|zyada se zyada|jitni (ho sakay|mumkin)|\b(sab|sari|saari|sara|sare)\b.{0,25}\bjobs?\b/i;
// A plain "show me all jobs" style request - starts a fresh search instead
// of refining the previous one.
const ALL_JOBS_PATTERN = /\b(all|every|sab|sari|saari|sare)\b.{0,25}\bjobs?\b|\bnew search\b|\bnayi search\b/i;

// Roman Urdu detection: if the person writes in Roman Urdu / Urdu-English
// mix, the assistant answers in the same language instead of English.
const URDU_WORDS = /\b(muj?he?a?|mera|meri|mere|hamen|ko|ka|ki|ke|sy|se|sab|sari|saari|sara|dhond|dhoond|dhundo|kro|karo|kar|do|dein|dena|chahiye|chayia|chahye|hai|hain|ha|ma|mein|kitni|kitna|kon|kaun|kosni|konsi|nhi|nahi|agr|agar|tak|aur|or|wala|wali|kam|zyada|batao|bta|dikhao|salam|assalam|aoa)\b/gi;
const detectLang = (text) => ((text.match(URDU_WORDS) || []).length >= 2 || /^\s*(salam|assalam)/i.test(text) ? "ur" : "en");
const tr = (lang, en, ur) => (lang === "ur" ? ur : en);

const ALLOWED_JOB_TYPES = ["Full-time", "Part-time", "Contract", "Internship", "Remote"];
const ALLOWED_EXPERIENCE = ["Entry Level", "Mid-Senior", "Director/VP"];

const MULTIPLIERS = { k: 1000, thousand: 1000, hazar: 1000, hazaar: 1000, lac: 100000, lakh: 100000, lakhs: 100000, lacs: 100000 };
const toAmount = (numStr, suffix) => {
  const n = parseFloat(String(numStr).replace(/,/g, ""));
  if (Number.isNaN(n)) return null;
  return Math.round(n * (MULTIPLIERS[(suffix || "").toLowerCase()] || 1));
};
const NUM = "(\\d[\\d,]*(?:\\.\\d+)?)(?:\\s*(k|thousand|hazar|hazaar|lac|lacs|lakh|lakhs)\\b)?";
// "70000 to 100000", "70k-100k", "70,000 se 1 lakh", "70000 sy 100000 tak"
const SALARY_RANGE = new RegExp(`${NUM}\\s*(?:-|–|—|to|se|sy|tak|and|aur)\\s*${NUM}`, "i");
const SALARY_MIN_ONLY = new RegExp(`(?:above|over|more than|at least|minimum|min|zyada|upar)\\s*(?:rs\\.?|pkr)?\\s*${NUM}|${NUM}\\s*(?:\\+|plus|se zyada|sy zyada|se upar)`, "i");
const SALARY_MAX_ONLY = new RegExp(`(?:under|below|less than|up\\s?to|upto|within)\\s*(?:rs\\.?|pkr)?\\s*${NUM}|${NUM}\\s*(?:se kam|sy kam|tak)`, "i");
const SALARY_WORD_SINGLE = new RegExp(`(?:salary|tankhwah|tankhwa|rs\\.?|pkr)\\s*(?:of|is|:)?\\s*${NUM}`, "i");

// Returns { salaryMin, salaryMax } (either may be undefined). Salaries on
// this platform are stored as monthly PKR amounts.
const parseSalary = (text) => {
  const range = text.match(SALARY_RANGE);
  if (range) {
    let [, a, aSuf, b, bSuf] = range;
    let lo = toAmount(a, aSuf || (bSuf && parseFloat(a) < 1000 ? bSuf : ""));
    let hi = toAmount(b, bSuf);
    // Salary-sized numbers only - avoids treating "2 to 3 years" as a salary.
    if (lo != null && hi != null && Math.max(lo, hi) >= 1000) {
      if (lo > hi) {
        // "70000 to 10000": most likely a dropped zero (100000) - otherwise
        // the two numbers were just typed back to front.
        if (hi * 10 >= lo && hi * 10 <= lo * 3) hi *= 10;
        else [lo, hi] = [hi, lo];
      }
      return { salaryMin: lo, salaryMax: hi };
    }
  }
  const minOnly = text.match(SALARY_MIN_ONLY);
  if (minOnly) {
    const v = minOnly[1] ? toAmount(minOnly[1], minOnly[2]) : toAmount(minOnly[3], minOnly[4]);
    if (v >= 1000) return { salaryMin: v };
  }
  const maxOnly = text.match(SALARY_MAX_ONLY);
  if (maxOnly) {
    const v = maxOnly[1] ? toAmount(maxOnly[1], maxOnly[2]) : toAmount(maxOnly[3], maxOnly[4]);
    if (v >= 1000) return { salaryMax: v };
  }
  const single = text.match(SALARY_WORD_SINGLE);
  if (single) {
    const v = toAmount(single[1], single[2]);
    if (v >= 1000) return { salaryMin: v };
  }
  return {};
};
const money = (n) => `Rs ${Number(n).toLocaleString("en-US")}`;
const describeSalary = ({ salaryMin, salaryMax }) => {
  if (salaryMin && salaryMax) return `${money(salaryMin)} – ${money(salaryMax)}`;
  if (salaryMin) return `${money(salaryMin)}+`;
  if (salaryMax) return `up to ${money(salaryMax)}`;
  return "";
};
// "any city" / "kisi bhi city/shehar" - the location they also typed is a
// preference, not a hard filter; don't let it exclude good matches
// elsewhere.
const ANY_CITY_PATTERN = /\bany (city|location)\b|kisi bhi (city|shehar)|\bhar city\b|\bkoi c?i?\s?city\b|\bksi\b.{0,12}\bcity\b/i;

// People abbreviate city names ("bwp", "lhr", "isb"). Map the common
// Pakistani abbreviations to the real city so they aren't ignored.
const CITY_ALIASES = {
  bwp: "bahawalpur", bhawalpur: "bahawalpur", bahawalpoor: "bahawalpur",
  lhr: "lahore", lahor: "lahore",
  khi: "karachi", krachi: "karachi", karchi: "karachi",
  isb: "islamabad", isl: "islamabad", islamabd: "islamabad",
  rwp: "rawalpindi", pindi: "rawalpindi",
  fsd: "faisalabad", lyallpur: "faisalabad",
  mux: "multan", mtn: "multan",
  psh: "peshawar", pwr: "peshawar",
  gjw: "gujranwala", skt: "sialkot", hyd: "hyderabad", qta: "quetta", sgd: "sargodha",
};

// "sirf / only / bas ... mein" - the person is narrowing to one thing, so
// don't drag along old filters from the previous search.
const ONLY_PATTERN = /\b(sirf|only|bas|just|sif)\b/i;

// Cities that actually appear on job postings (so a city that isn't in the
// built-in list, e.g. "Sahiwal", still works). Cached briefly.
let dbCityCache = { at: 0, list: [] };
const getDbCities = async () => {
  if (Date.now() - dbCityCache.at < 5 * 60 * 1000) return dbCityCache.list;
  try {
    const locs = await Job.distinct("location", { isActive: true });
    const list = [...new Set(locs.map((l) => String(l).split(",")[0].trim().toLowerCase()).filter((c) => c && c !== "remote" && c.length < 40))];
    dbCityCache = { at: Date.now(), list };
  } catch (e) {
    // fall back to whatever we had
  }
  return dbCityCache.list;
};

// Words that can precede "ma/mein/in" but are definitely not a city.
const NOT_A_CITY = new Set([
  "jobs", "job", "website", "web", "site", "platform", "cv", "resume", "profile", "skills", "remote", "pakistan",
  "full", "part", "time", "salary", "range", "list", "all", "sab", "sari", "saari", "koi", "kuch", "mera", "meri",
  "mujhe", "muja", "muj", "aur", "lakin", "lekin", "mein", "main", "this", "that", "here", "there",
]);

// Plain Levenshtein edit distance - used below so a misspelled city
// ("bahawapur" instead of "bahawalpur") still resolves correctly instead of
// silently being dropped, which is a common source of "wrong"-feeling
// replies since people frequently type city names phonetically.
const editDistance = (a, b) => {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]);
    }
  }
  return dp[a.length][b.length];
};

/**
 * Very lightweight natural-language parsing: pulls out recognizable
 * skills, a category, a location, a remote flag, a job type, and an
 * experience level from a free-text message so we can turn it into a
 * structured job search. This keeps the assistant fast and
 * dependency-free while still feeling conversational to the user.
 */
const parseMessage = (message, extraCities = []) => {
  const lower = message.toLowerCase();

  const skills = SKILL_TAXONOMY.filter((skill) => skillRegex(skill).test(lower));

  // Word-boundary match, not a raw substring check - ".includes()" would
  // also "find" a city inside an unrelated longer word. Sorted longest
  // first so a two-word city like "san francisco" is tried before any
  // single-word city that might otherwise match part of it.
  const allLocations = [...new Set([...COMMON_LOCATIONS, ...extraCities])];
  const sortedLocations = allLocations.sort((a, b) => b.length - a.length);
  const escLoc = (loc) => loc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let location = sortedLocations.find((loc) => new RegExp(`\\b${escLoc(loc)}\\b`, "i").test(lower));

  // Abbreviations: "bwp", "lhr", "isb"...
  if (!location) {
    const alias = (lower.match(/[a-z]{3,}/g) || []).find((w) => CITY_ALIASES[w]);
    if (alias) location = CITY_ALIASES[alias];
  }

  // No exact match - try a fuzzy one. People frequently type city names
  // phonetically ("bahawapur" for "Bahawalpur").
  if (!location) {
    const words = lower.match(/[a-z]{4,}/g) || [];
    let best = null;
    for (const word of words) {
      if (NOT_A_CITY.has(word)) continue;
      for (const loc of sortedLocations) {
        const singleWordLoc = loc.split(" ").pop();
        const distance = editDistance(word, singleWordLoc);
        const tolerance = singleWordLoc.length <= 6 ? 1 : 2;
        if (distance <= tolerance && (!best || distance < best.distance)) {
          best = { loc, distance };
        }
      }
    }
    location = best?.loc;
  }

  // "<something> ma/mein/in" where <something> isn't a known city, skill or
  // field: treat it as a place name anyway so we answer "no jobs in X"
  // instead of silently searching somewhere else.
  if (!location) {
    const m = lower.match(/\b([a-z]{4,})\s+(?:ma|mein|me|main|mai|mn|in)\b/);
    const word = m?.[1];
    if (word && !NOT_A_CITY.has(word) && !SKILL_TAXONOMY.includes(word) && !Object.values(CATEGORY_PATTERNS).some((re) => re.test(word)) && !JOB_TYPE_PATTERNS.some((jt) => jt.pattern.test(word))) {
      location = word;
    }
  }
  const isRemote = REMOTE_PATTERN.test(lower);
  const jobType = JOB_TYPE_PATTERNS.find((jt) => jt.pattern.test(lower))?.label;
  const experienceLevel = EXPERIENCE_PATTERNS.find((ex) => ex.pattern.test(lower))?.label;
  const category = Object.keys(CATEGORY_PATTERNS).find((cat) => CATEGORY_PATTERNS[cat].test(lower));

  const { salaryMin, salaryMax } = parseSalary(lower);

  return { skills, location, isRemote, jobType, experienceLevel, category, salaryMin, salaryMax };
};

const titleCase = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());

const describeCriteria = ({ skills, location, isRemote, jobType, experienceLevel, category, salaryMin, salaryMax }) => {
  const parts = [];
  if (category) parts.push(`${category}`);
  if (skills.length) parts.push(skills.slice(0, 3).join(", "));
  if (location) parts.push(titleCase(location));
  if (isRemote) parts.push("Remote");
  if (jobType) parts.push(jobType);
  if (experienceLevel) parts.push(experienceLevel);
  const sal = describeSalary({ salaryMin, salaryMax });
  if (sal) parts.push(sal);
  return parts;
};

// Only values the assistant itself could have produced are accepted back
// from the client - the "context" is user-controlled input and ends up in
// database queries/regexes.
const sanitizeContext = (ctx) => {
  if (!ctx || typeof ctx !== "object") return {};
  const out = {};
  if (Array.isArray(ctx.skills)) out.skills = ctx.skills.filter((s) => SKILL_TAXONOMY.includes(s)).slice(0, 10);
  if (CATEGORY_PATTERNS[ctx.category]) out.category = ctx.category;
  if (typeof ctx.location === "string" && /^[a-z][a-z .'-]{1,38}$/i.test(ctx.location)) out.location = ctx.location.toLowerCase();
  if (ctx.isRemote === true) out.isRemote = true;
  if (ALLOWED_JOB_TYPES.includes(ctx.jobType)) out.jobType = ctx.jobType;
  if (ALLOWED_EXPERIENCE.includes(ctx.experienceLevel)) out.experienceLevel = ctx.experienceLevel;
  if (Number.isFinite(ctx.salaryMin) && ctx.salaryMin > 0) out.salaryMin = Math.min(ctx.salaryMin, 1e8);
  if (Number.isFinite(ctx.salaryMax) && ctx.salaryMax > 0) out.salaryMax = Math.min(ctx.salaryMax, 1e8);
  return out;
};

// Follow-up answers ("full-time", "50000 to 90000") refine the previous
// search instead of starting over; anything newly typed wins.
const mergeWithContext = (parsed, ctx) => ({
  skills: parsed.skills.length ? parsed.skills : ctx.skills || [],
  category: parsed.category || ctx.category,
  location: parsed.location || ctx.location,
  isRemote: parsed.isRemote || ctx.isRemote || false,
  jobType: parsed.jobType || ctx.jobType,
  experienceLevel: parsed.experienceLevel || ctx.experienceLevel,
  salaryMin: parsed.salaryMin ?? (parsed.salaryMax ? undefined : ctx.salaryMin),
  salaryMax: parsed.salaryMax ?? (parsed.salaryMin ? undefined : ctx.salaryMax),
});

const SALARY_CHIPS = [
  { label: "Rs 30k – 60k", message: "salary 30000 to 60000" },
  { label: "Rs 60k – 100k", message: "salary 60000 to 100000" },
  { label: "Rs 100k+", message: "salary 100000+" },
];

// Chips for whatever we still don't know - these are the "which type?
// what salary? which field?" questions in clickable form.
const buildFollowUps = (p, lang) => {
  const chips = [];
  if (!p.jobType && !p.isRemote) {
    chips.push(
      { label: "Full-time", message: "Full-time" },
      { label: "Part-time", message: "Part-time" },
      { label: "Remote", message: "Remote" },
      { label: tr(lang, "Internship", "Internship"), message: "Internship" }
    );
  }
  if (!p.salaryMin && !p.salaryMax) chips.push(...SALARY_CHIPS);
  if (!p.category && !p.skills.length) {
    chips.push(
      { label: "Engineering", message: "Engineering jobs" },
      { label: "Design", message: "Design jobs" },
      { label: "Marketing", message: "Marketing jobs" },
      { label: "Data & AI", message: "Data & AI jobs" }
    );
  }
  return chips;
};

const buildQuestion = (p, lang) => {
  const asks = [];
  if (!p.jobType && !p.isRemote) {
    asks.push(tr(lang, "Which type do you want — Full-time, Part-time, Remote or Internship?", "Kis tarah ki job chahiye — Full-time, Part-time, Remote ya Internship?"));
  }
  if (!p.salaryMin && !p.salaryMax) {
    asks.push(tr(lang, "What salary range (e.g. 70000 to 100000 per month)?", "Salary ki range kitni chahiye (misaal: 70000 se 100000 mahana)?"));
  }
  if (!p.category && !p.skills.length) {
    asks.push(tr(lang, "And which field or skill — Engineering, Design, Marketing, React…?", "Aur kis field ya skill ki job chahiye — Engineering, Design, Marketing, React…?"));
  }
  return asks.join(" ");
};

const buildReply = ({ lang, filters, count, total, hasStructuredFilters, usedFallback, anyCity }) => {
  const parts = describeCriteria({ ...filters, skills: filters.skills || [] });
  if (anyCity && filters.location) parts.push(tr(lang, "+ other cities", "+ dusre shehar"));
  const what = parts.join(", ");

  if (count === 0) {
    if (hasStructuredFilters) {
      return tr(
        lang,
        `No jobs are available right now for: ${what}. Try a wider salary range, a nearby city, or drop one filter.`,
        `Abhi "${what}" ke liye koi job nahi mili. Salary range barha kar, kisi aur shehar mein, ya koi ek filter hata kar dobara try karein.`
      );
    }
    return tr(
      lang,
      "I couldn't find anything matching that. Try a skill (React, Python…), a field, a city, a job type, or a salary range like 70000 to 100000.",
      "Is naam se kuch nahi mila. Koi skill (React, Python…), field, shehar, job type ya salary range (jaise 70000 se 100000) likh kar dekhein."
    );
  }

  const countText = total > count
    ? tr(lang, `${count} of ${total}`, `${total} mein se ${count}`)
    : `${count}`;
  const lead = usedFallback
    ? tr(lang, `I found ${countText} role(s) related to what you asked`, `Aap ki baat se milti julti ${countText} job(s) mili hain`)
    : what
      ? tr(lang, `Found ${countText} job(s) for ${what}`, `${what} ke liye ${countText} job(s) mili hain`)
      : tr(lang, `Here are ${countText} jobs from the website`, `Website ki ${countText} jobs ye hain`);
  return `${lead}. ${tr(lang, "Location and salary are shown on each one — tap to open.", "Har job ke saath location aur salary likhi hai — kholne ke liye tap karein.")}`;
};

// @desc    AI assistant: parse a natural-language message and return matching jobs
// @route   POST /api/assistant/query
// @access  Public (optionalAuth)
const query = asyncHandler(async (req, res) => {
  const { context } = req.body;
  // Coerced + capped: a non-string message used to crash on .trim() (500),
  // and an unbounded one would be run through dozens of regexes.
  const trimmed = (typeof req.body.message === "string" ? req.body.message : "").trim().slice(0, 500);

  if (!trimmed) {
    res.status(400);
    throw new Error("Message is required");
  }

  const lang = detectLang(trimmed);

  // ---- Small-talk / help, answered without touching the jobs search at all ----
  if (GREETING_PATTERN.test(trimmed) && trimmed.length < 25) {
    return res.json({
      success: true,
      reply: tr(
        lang,
        "Hi! Ask for \"all jobs\", or tell me a skill, field, city, job type or salary range (e.g. 70000 to 100000) and I'll pull real listings from Aurelius AI.",
        "Assalam o Alaikum! \"Sari jobs dikhao\" likhein, ya skill, field, shehar, job type ya salary range (jaise 70000 se 100000) batayein — main website ki asli jobs nikal dunga."
      ),
      jobs: [],
      parsed: null,
      suggestions: [{ label: tr(lang, "Show all jobs", "Sari jobs dikhao"), message: "all jobs" }],
    });
  }
  if (HELP_PATTERN.test(trimmed)) {
    return res.json({
      success: true,
      reply: tr(
        lang,
        "I search live listings on Aurelius AI. Try \"all jobs\", \"remote React jobs\", \"marketing jobs in Lahore\", \"jobs 70000 to 100000\" or \"how many jobs are on the site\".",
        "Main Aurelius AI ki live jobs search karta hoon. Likhein: \"sari jobs\", \"remote React jobs\", \"Lahore mein marketing jobs\", \"70000 se 100000 ki jobs\" ya \"website par kitni jobs hain\"."
      ),
      jobs: [],
      parsed: null,
    });
  }

  // ---- "How many jobs/companies..." - answered with real, live counts ----
  if (STATS_PATTERN.test(trimmed)) {
    const [jobCount, companyCount] = await Promise.all([
      Job.countDocuments({ isActive: true }),
      Company.countDocuments(),
    ]);
    return res.json({
      success: true,
      reply: tr(
        lang,
        `Right now there ${jobCount === 1 ? "is" : "are"} ${jobCount} active job posting${jobCount === 1 ? "" : "s"} from ${companyCount} compan${companyCount === 1 ? "y" : "ies"} on Aurelius AI.`,
        `Abhi Aurelius AI par ${companyCount} companies ki ${jobCount} active jobs hain.`
      ),
      jobs: [],
      parsed: null,
    });
  }

  const dbCities = await getDbCities();
  const parsed = parseMessage(trimmed, dbCities);
  const startsFresh = ALL_JOBS_PATTERN.test(trimmed) || ONLY_PATTERN.test(trimmed);
  const ctxFilters = startsFresh ? {} : sanitizeContext(context);
  let filters = mergeWithContext(parsed, ctxFilters);

  const wantsMax = MAX_RESULTS_PATTERN.test(trimmed);
  const anyCity = ANY_CITY_PATTERN.test(trimmed);
  const wantsProfile = USE_PROFILE_PATTERN.test(trimmed);

  // "use my CV/skills" - pull the signed-in seeker's own profile skills +
  // whatever their uploaded resume extracted, so results can be ranked by
  // real fit instead of just recency. optionalAuth (see the route) attaches
  // req.user when a valid token is sent, but never requires one.
  let seekerSkills = [];
  let profileNote = "";
  if (wantsProfile) {
    if (!req.user) {
      profileNote = tr(lang, "Sign in so I can match this to your saved CV — showing a general search for now. ", "Apni CV se match karne ke liye pehle login karein — abhi aam search dikha raha hoon. ");
    } else {
      const [me, myResume] = await Promise.all([
        User.findById(req.user._id).select("skills"),
        getCurrentResume(req.user._id),
      ]);
      seekerSkills = [...new Set([...(me?.skills || []), ...(myResume?.extractedSkills || [])])];
      if (!seekerSkills.length) {
        profileNote = tr(lang, "I couldn't find any skills on your profile or resume yet — add some or upload a CV first for personalized matches. ", "Aap ki profile ya CV mein abhi skills nahi mili — pehle CV upload karein ya skills add karein. ");
      }
    }
  }

  const hasAnyFilter = (f) => Boolean(f.skills?.length || f.location || f.isRemote || f.jobType || f.experienceLevel || f.category || f.salaryMin || f.salaryMax);

  // Runs one search for a set of filters.
  const searchFor = async (f) => {
    const structured = hasAnyFilter(f);
    // Broad "show me jobs" requests get a generous first page; targeted
    // searches stay short.
    const limit = wantsMax || !structured ? 20 : 10;
    const andClauses = [{ isActive: true }];

    if (f.skills?.length) {
      andClauses.push({ skillsRequired: { $in: f.skills.map((s) => new RegExp(`^${escapeRegex(s)}$`, "i")) } });
    }
    if (f.category) {
      andClauses.push({ $or: [{ title: CATEGORY_PATTERNS[f.category] }, { skillsRequired: CATEGORY_PATTERNS[f.category] }] });
    }
    // A location is only a hard filter when the person didn't also say "or
    // any city" / "kisi bhi city".
    if (f.location && !anyCity) {
      andClauses.push({ location: new RegExp(escapeRegex(f.location), "i") });
    }
    // A job can be "remote" via its location field OR its jobType field.
    if (f.isRemote) {
      andClauses.push({ $or: [{ location: /remote/i }, { jobType: "Remote" }] });
    }
    if (f.jobType) andClauses.push({ jobType: f.jobType });
    if (f.experienceLevel) andClauses.push({ experienceLevel: f.experienceLevel });

    // Salary: keep jobs whose posted range overlaps the requested range.
    // Jobs that don't disclose a salary can't be matched, so they're left
    // out when the person asked for one.
    if (f.salaryMin) {
      andClauses.push({ $or: [{ salaryMax: { $gte: f.salaryMin } }, { salaryMax: 0, salaryMin: { $gte: f.salaryMin } }] });
    }
    if (f.salaryMax) {
      andClauses.push({ $or: [{ salaryMin: { $gt: 0, $lte: f.salaryMax } }, { salaryMin: 0, salaryMax: { $gt: 0, $lte: f.salaryMax } }] });
    }
    if (f.salaryMin || f.salaryMax) {
      andClauses.push({ $or: [{ salaryMin: { $gt: 0 } }, { salaryMax: { $gt: 0 } }] });
    }

    const total = await Job.countDocuments({ $and: andClauses });

    let jobs;
    if (seekerSkills.length) {
      // Personalized: pull a wider candidate pool, score every candidate
      // against the seeker's skills, then cut down to `limit`.
      const candidates = await Job.find({ $and: andClauses })
        .populate("company", "name location logo")
        .sort("-createdAt")
        .limit(60);
      jobs = candidates
        .map((job) => ({ job, matchScore: scoreApplicant(job, seekerSkills, []).matchScore }))
        .sort((a, b) => b.matchScore - a.matchScore)
        .slice(0, limit)
        .map(({ job, matchScore }) => ({ ...job.toObject(), matchScore }));
    } else {
      jobs = await Job.find({ $and: andClauses })
        .populate("company", "name location logo")
        .sort("-createdAt")
        .limit(limit);
    }
    return { jobs, total, limit, structured };
  };

  let { jobs, total, limit, structured: hasStructuredFilters } = await searchFor(filters);
  let relaxedNote = "";

  // Nothing matched the combined filters. If that's because earlier filters
  // were carried over ("Engineering, Full-time" + "only in Bahawalpur"),
  // don't just say "nothing" - retry with only what the person just typed,
  // and say clearly that the old filters were dropped.
  if (!jobs.length && Object.keys(ctxFilters).length) {
    const justNow = mergeWithContext(parsed, {});
    if (hasAnyFilter(justNow) && JSON.stringify(justNow) !== JSON.stringify(filters)) {
      const retry = await searchFor(justNow);
      if (retry.jobs.length) {
        const dropped = describeCriteria({ ...filters, skills: filters.skills || [] }).join(", ");
        relaxedNote = tr(
          lang,
          `No jobs matched all of: ${dropped}. Showing everything for just what you asked now instead.\n\n`,
          `"${dropped}" sab ek saath wali koi job nahi mili. Is liye sirf wo dikha raha hoon jo aap ne abhi poocha.\n\n`
        );
        ({ jobs, total, limit, structured: hasStructuredFilters } = retry);
        filters = justNow;
      }
    }
  }

  let usedFallback = false;

  // Only fall back to a loose full-text search when nothing structured could
  // be parsed at all (truly freeform input) AND nothing matched.
  if (!jobs.length && !hasStructuredFilters) {
    try {
      jobs = await Job.find(
        { isActive: true, $text: { $search: trimmed } },
        { score: { $meta: "textScore" } }
      )
        .populate("company", "name location logo")
        .sort({ score: { $meta: "textScore" } })
        .limit(limit);
      usedFallback = jobs.length > 0;
    } catch (err) {
      jobs = [];
    }
  }

  let reply = relaxedNote + profileNote + buildReply({
    lang, filters, count: jobs.length, total: usedFallback ? jobs.length : total, hasStructuredFilters, usedFallback, anyCity,
  });

  // Guided flow: after showing jobs, ask the person to narrow things down
  // (type / salary / field) - whenever there's more to see or they asked
  // for everything.
  let suggestions = [];
  if (jobs.length && (!hasStructuredFilters || total > jobs.length)) {
    const question = buildQuestion(filters, lang);
    if (question) {
      reply += `\n\n${tr(lang, "To narrow it down: ", "Behtar results ke liye batayein: ")}${question}`;
      suggestions = buildFollowUps(filters, lang);
    }
  }
  if (hasStructuredFilters || jobs.length) {
    suggestions.push({ label: tr(lang, "New search", "Nayi search"), message: "all jobs" });
  }

  res.json({
    success: true,
    reply,
    jobs,
    total,
    parsed,
    // Echoed back by the client with its next message so follow-ups
    // ("full-time", "70000 to 100000") refine this search.
    context: sanitizeContext(filters),
    suggestions,
  });
});

module.exports = { query, parseMessage, detectLang, tr };
