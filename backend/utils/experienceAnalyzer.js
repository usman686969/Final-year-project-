/**
 * Aurelius AI - Experience Analyzer
 *
 * Reads a CV's text and estimates the candidate's real work history:
 *   - total years of experience (from date ranges such as "Jan 2021 – Present",
 *     "03/2020 - 06/2022" or "2019-2022", overlapping jobs counted once)
 *   - number of jobs and internships
 *   - number of projects
 *   - when they last worked (and whether a role is current)
 *   - the experience level that implies (Entry / Mid-Senior / Director)
 *
 * Date ranges found in the Education section (or next to words like
 * "BS", "University", "Intermediate") are NOT counted as work experience,
 * and ranges in the Projects section count as projects.
 *
 * CVs have no fixed format, so these are estimates - the UI labels them
 * with "~". experienceFit() then compares the result with a job's required
 * experience level for the Hire Score.
 */

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const YEAR = "((?:19|20)\\d{2})(?!\\d)";
const DATE = `(?:${MONTH}\\.?\\s*,?\\s*'?${YEAR}|(?<!\\d)(\\d{1,2})\\s*[/.-]\\s*${YEAR}|(?<!\\d)${YEAR})`;
const SEP = "\\s*(?:-|–|—|to|till|until)\\s*";
const PRESENT = "(present|current(?:ly)?|now|ongoing|till date|to date|date)";
const RANGE_RE = () => new RegExp(`${DATE}${SEP}(?:${DATE}|${PRESENT})`, "gi");

// Section headings in a CV, and what kind of section each starts.
const HEADINGS = [
  { type: "experience", re: /^(work(ing)?\s+|professional\s+|relevant\s+|industry\s+)?(experience|employment(\s+history)?|work\s+history|career(\s+history)?|internships?|job\s+history)\b/i },
  { type: "projects", re: /^((academic|personal|key|selected|major|final\s+year|university)\s+)?projects?\b|^portfolio\b/i },
  { type: "education", re: /^(education(al)?(\s+background|\s+history)?|academic(s|\s+background|\s+qualifications?)?|qualifications?)\b/i },
  {
    type: "other",
    re: /^(skills|technical\s+skills|core\s+skills|summary|profile|objective|career\s+objective|about(\s+me)?|certifications?|courses|achievements|awards|honou?rs|languages|interests|hobbies|references|volunteer(ing)?|activities|publications|contact|personal\s+(info|information|details))\b/i,
  },
];

const EDUCATION_WORDS = /\b(bs|bsc|b\.sc|bscs|bsse|bsit|bba|bcom|mba|ms|msc|m\.sc|mphil|phd|bachelor'?s?|master'?s?|matric(ulation)?|intermediate|fsc|f\.sc|ics|i\.com|a[- ]?levels?|o[- ]?levels?|university|college|school|degree|cgpa|gpa|semester)\b/i;
const WORK_WORDS = /\b(intern(ship)?|developer|engineer|manager|analyst|designer|officer|executive|associate|consultant|assistant|lead|specialist|freelance(r)?|company|ltd|pvt|inc|llc|technologies|solutions|software house|agency|worked|working)\b/i;
const BULLET = /^\s*([•\-*▪●◦►✓➢>]|\d+[.)])\s+/;

const monthsBetween = (a, b) => (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());

// One side of a range -> a Date. Year-only dates use mid-year so "2019-2022"
// reads as ~3 years rather than 4.
const toDate = (monthName, monthNum, year, isEnd) => {
  const y = Number(year);
  if (monthName) return new Date(y, MONTHS[monthName.slice(0, 3).toLowerCase()], 1);
  if (monthNum) {
    const m = Number(monthNum);
    if (m >= 1 && m <= 12) return new Date(y, m - 1, 1);
  }
  return new Date(y, isEnd ? 6 : 6, 1);
};

const headingType = (line) => {
  const t = line.trim().replace(/[:\-–—_|]+$/, "").trim();
  if (!t || t.length > 45) return null;
  if (RANGE_RE().test(t)) return null;
  // PDF extraction sometimes splits a word ("EDUCAT ION"); for short
  // all-caps lines also try the version without spaces.
  const squashed = /^[A-Z\s&]+$/.test(t) ? t.replace(/\s+/g, "") : null;
  const h = HEADINGS.find((x) => x.re.test(t) || (squashed && x.re.test(squashed)));
  return h ? h.type : null;
};

/**
 * Splits the CV into lines tagged with the section they belong to.
 */
const sectionize = (text) => {
  const lines = String(text || "").split(/\r?\n/);
  let section = "unknown";
  return lines.map((raw) => {
    const type = headingType(raw);
    if (type) {
      section = type;
      return { text: raw, section, heading: true };
    }
    return { text: raw, section, heading: false };
  });
};

// Rough count of distinct projects listed in the Projects section(s).
const countProjects = (lines) => {
  const proj = lines.filter((l) => l.section === "projects" && !l.heading && l.text.trim());
  if (!proj.length) return 0;
  // Project names usually sit on their own short line starting with a
  // capital letter; descriptions are bulleted, longer, or wrapped
  // continuations (which start lower-case). "App A | App B" is two projects.
  const titles = proj
    .filter((l) => {
      const t = l.text.trim();
      return !BULLET.test(t) && t.length <= 80 && !/[.]$/.test(t) && /^[A-Z0-9]/.test(t);
    })
    .reduce((n, l) => n + l.text.split(/\s\|\s/).filter((part) => part.trim()).length, 0);
  const bullets = proj.filter((l) => BULLET.test(l.text));
  const estimate = titles || Math.ceil(bullets.length / 2);
  return Math.min(estimate, 15);
};

/**
 * Main entry: analyze a CV's text.
 */
const analyzeExperience = (text, now = new Date()) => {
  const lines = sectionize(text);
  const entries = [];
  let projectRanges = 0;

  lines.forEach((line, i) => {
    if (line.heading) return;
    const re = RANGE_RE();
    let m;
    while ((m = re.exec(line.text)) !== null) {
      const startYear = m[2] || m[4] || m[5];
      const start = toDate(m[1], m[3], startYear, false);
      const isCurrent = Boolean(m[11]);
      const endYear = m[7] || m[9] || m[10];
      const end = isCurrent ? new Date(now.getFullYear(), now.getMonth(), 1) : toDate(m[6], m[8], endYear, true);

      const months = monthsBetween(start, end);
      if (!(months >= 0 && months <= 50 * 12) || start > now) continue;

      // The job title / organisation is on this line or the one above it
      // (not the line below - that already belongs to the next entry).
      const titleContext = [lines[i - 1]?.text || "", line.text].join(" ");
      const looksEducation = EDUCATION_WORDS.test(titleContext) && !WORK_WORDS.test(titleContext);

      if (line.section === "education" || (line.section !== "experience" && looksEducation)) continue;
      // Projects - including "Self-directed / personal projects" listed under Experience.
      if (line.section === "projects" || /\b(self[- ]directed|personal|side|hobby)\s+projects?\b/i.test(line.text)) {
        projectRanges += 1;
        continue;
      }
      entries.push({
        start,
        end,
        months: Math.max(1, months),
        current: isCurrent,
        internship: /\bintern(ship)?\b/i.test(line.text) || (!WORK_WORDS.test(line.text.replace(/\bintern(ship)?\b/gi, "")) && /\bintern(ship)?\b/i.test(lines[i - 1]?.text || "")),
        line: line.text.trim().slice(0, 120),
      });
    }
  });

  // Total months with overlapping roles merged (two jobs at once count once).
  const mergedMonths = (list) => {
    const sorted = [...list].sort((a, b) => a.start - b.start);
    let total = 0;
    let curStart = null;
    let curEnd = null;
    sorted.forEach((e) => {
      if (!curStart) {
        curStart = e.start;
        curEnd = e.end;
      } else if (e.start <= curEnd) {
        if (e.end > curEnd) curEnd = e.end;
      } else {
        total += Math.max(1, monthsBetween(curStart, curEnd));
        curStart = e.start;
        curEnd = e.end;
      }
    });
    if (curStart) total += Math.max(1, monthsBetween(curStart, curEnd));
    return total;
  };

  const jobs = entries.filter((e) => !e.internship);
  const internships = entries.filter((e) => e.internship);
  const jobMonths = mergedMonths(jobs);
  const internMonths = mergedMonths(internships);

  // "5+ years of experience" written in a summary - used when no dates exist.
  const claimed = String(text || "").match(/(\d{1,2})\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:professional\s+|work\s+|industry\s+|hands[- ]on\s+|relevant\s+)?experience/i);
  const claimedYears = claimed ? Math.min(Number(claimed[1]), 40) : null;

  let years = Math.round((jobMonths / 12) * 10) / 10;
  let source = entries.length ? "dates" : "none";
  if (!jobMonths && claimedYears) {
    years = claimedYears;
    source = "stated";
  }

  // Internships count for half when judging the level (they're real but junior experience).
  const effectiveYears = Math.round((years + (internMonths / 12) * 0.5) * 10) / 10;

  const last = entries.reduce((acc, e) => (!acc || e.end > acc.end ? e : acc), null);
  const recencyMonths = last ? Math.max(0, monthsBetween(last.end, now)) : null;

  const projects = Math.max(countProjects(lines), projectRanges);

  return {
    years,
    effectiveYears,
    internshipMonths: internMonths,
    jobs: jobs.length,
    internships: internships.length,
    projects,
    current: entries.some((e) => e.current),
    lastWorkedAt: last ? last.end : null,
    recencyMonths,
    claimedYears,
    source, // "dates" | "stated" | "none"
    level: effectiveYears >= 8 ? "Director/VP" : effectiveYears >= 3 ? "Mid-Senior" : "Entry Level",
    analyzedAt: now,
  };
};

/**
 * A stored analysis gets older every day: someone "currently" working has
 * gained experience since, and a past role ended longer ago. This brings the
 * time-based numbers up to date without re-reading the CV.
 */
const refreshExperience = (exp, now = new Date()) => {
  if (!exp || !exp.source) return exp || null;
  const plain = typeof exp.toObject === "function" ? exp.toObject() : { ...exp };
  const analyzedAt = plain.analyzedAt ? new Date(plain.analyzedAt) : now;
  if (plain.current) {
    const extra = Math.max(0, monthsBetween(analyzedAt, now)) / 12;
    plain.years = Math.round(((plain.years || 0) + extra) * 10) / 10;
    plain.effectiveYears = Math.round(((plain.effectiveYears || 0) + extra) * 10) / 10;
    plain.recencyMonths = 0;
  } else if (plain.lastWorkedAt) {
    plain.recencyMonths = Math.max(0, monthsBetween(new Date(plain.lastWorkedAt), now));
  }
  const y = plain.effectiveYears || 0;
  plain.level = y >= 8 ? "Director/VP" : y >= 3 ? "Mid-Senior" : "Entry Level";
  return plain;
};

const fmtYears = (y) => (y < 1 ? `${Math.round(y * 12)} months` : `${y} year${y === 1 ? "" : "s"}`);

/**
 * How well a candidate's experience fits a job's required level.
 * Returns { score: 0-100, status: "meets"|"below"|"above"|"unknown", summary }.
 */
const experienceFit = (rawExp, jobLevel = "Entry Level") => {
  const exp = refreshExperience(rawExp);
  if (!exp || (exp.source === "none" && !exp.projects && !exp.internships)) {
    return {
      score: jobLevel === "Entry Level" ? 60 : 40,
      status: "unknown",
      summary: "No dated work experience found on the CV",
    };
  }

  const y = exp.effectiveYears || 0;
  let score;
  let status;
  let summary;

  const have = y > 0 ? `~${fmtYears(y)}` : "No work experience found";

  if (jobLevel === "Director/VP") {
    score = y >= 8 ? 100 : y >= 6 ? 75 : y >= 4 ? 50 : 25;
    status = y >= 8 ? "meets" : "below";
    summary = `${have} — ${y >= 8 ? "meets" : "below"} the 8+ years expected`;
  } else if (jobLevel === "Mid-Senior") {
    score = y >= 3 ? 100 : y >= 2 ? 75 : y >= 1 ? 50 : 25;
    status = y >= 3 ? "meets" : "below";
    summary = `${have} — ${y >= 3 ? "meets" : "below"} the 3+ years expected`;
  } else {
    // Entry level: fresh graduates are welcome; internships and projects
    // show readiness, very senior people may be over-qualified.
    if (y > 6) {
      score = 75;
      status = "above";
      summary = `~${fmtYears(y)} — more than an entry-level role usually needs`;
    } else if (y >= 0.5 || exp.internships > 0 || exp.projects >= 2) {
      score = 100;
      status = "meets";
      const bits = [];
      if (y >= 0.5) bits.push(`~${fmtYears(y)} experience`);
      if (exp.internships) bits.push(`${exp.internships} internship${exp.internships > 1 ? "s" : ""}`);
      if (exp.projects) bits.push(`${exp.projects} project${exp.projects > 1 ? "s" : ""}`);
      summary = `${bits.join(", ")} — good for entry level`;
    } else {
      score = 70;
      status = "meets";
      summary = "Fresh profile — no internships or projects found yet";
    }
  }

  // Someone whose last role ended long ago is a weaker match than someone working now.
  if (!exp.current && exp.recencyMonths != null && exp.recencyMonths > 24 && status !== "unknown") {
    score = Math.max(0, score - 15);
    summary += ` · last role ended ${Math.round(exp.recencyMonths / 12)}+ years ago`;
  }

  if (exp.source === "stated") summary += " (as stated on the CV)";

  return { score, status, summary };
};

module.exports = { analyzeExperience, experienceFit, refreshExperience };
