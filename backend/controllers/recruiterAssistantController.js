const asyncHandler = require("express-async-handler");
const Job = require("../models/Job");
const Company = require("../models/Company");
const { SKILL_TAXONOMY } = require("../utils/resumeAnalyzer");
const { parseMessage, detectLang, tr } = require("./assistantController");

/**
 * Recruiter job-posting assistant.
 *
 * No external LLM: it combines (a) a built-in knowledge base of common roles
 * (typical skills, responsibilities) with (b) REAL market data from the jobs
 * already posted on this platform (what skills similar jobs ask for, what
 * they pay), and returns ready-to-apply form values. Skills are always
 * restricted to the platform's skill taxonomy - that's the vocabulary the
 * resume analyzer extracts from CVs, so only those skills can ever match a
 * seeker's resume.
 */

// Order matters: more specific roles first ("full stack" before "frontend").
const ROLES = [
  {
    key: "fullstack", re: /full[\s-]?stack|mern|mean stack/i, title: "Full Stack Developer",
    core: ["react", "node.js", "mongodb", "javascript", "rest api", "git"],
    nice: ["typescript", "express", "docker", "aws", "ci/cd"],
    resp: [
      "Design, build and maintain web features across the frontend and backend",
      "Develop clean, well-tested REST APIs and connect them to responsive user interfaces",
      "Model and query databases for performance and reliability",
      "Review code, fix bugs and improve application performance",
    ],
  },
  {
    key: "frontend", re: /front[\s-]?end|ui developer|react developer|web developer|javascript developer/i, title: "Frontend Engineer",
    core: ["react", "javascript", "html", "css", "git"],
    nice: ["typescript", "redux", "next.js", "tailwind", "rest api"],
    resp: [
      "Build fast, accessible and responsive user interfaces from design mockups",
      "Turn UI/UX designs into reusable, well-structured components",
      "Integrate frontend screens with REST APIs",
      "Test across browsers and devices, and keep performance high",
    ],
  },
  {
    key: "backend", re: /back[\s-]?end|api developer|node developer|django|python developer|java developer|laravel|php developer/i, title: "Backend Engineer",
    core: ["node.js", "rest api", "mongodb", "sql", "git"],
    nice: ["python", "docker", "redis", "aws", "microservices"],
    resp: [
      "Design and build secure, scalable APIs and services",
      "Model data and write efficient database queries",
      "Write automated tests and monitor services in production",
      "Collaborate with frontend and product teams to ship features",
    ],
  },
  {
    key: "mobile", re: /mobile|flutter|android|ios|react native|app developer/i, title: "Mobile App Developer",
    core: ["flutter", "dart", "rest api", "git"],
    nice: ["firebase", "kotlin", "swift", "android", "ios"],
    resp: [
      "Build and maintain high-quality mobile apps for Android and iOS",
      "Integrate apps with backend APIs and third-party services",
      "Ship smooth, crash-free releases and respond to user feedback",
      "Work with designers to deliver polished mobile experiences",
    ],
  },
  {
    key: "devops", re: /devops|cloud|sre\b|site reliability|infrastructure|sysadmin/i, title: "DevOps / Cloud Engineer",
    core: ["aws", "docker", "kubernetes", "ci/cd", "linux"],
    nice: ["terraform", "azure", "gcp", "monitoring", "git"],
    resp: [
      "Build and maintain CI/CD pipelines and cloud infrastructure",
      "Containerise and deploy services reliably and securely",
      "Monitor systems, respond to incidents and improve uptime",
      "Automate repetitive operations work with infrastructure as code",
    ],
  },
  {
    key: "ml", re: /machine learning|\bml\b|\bai\b|deep learning|nlp|data scientist/i, title: "Data Scientist",
    core: ["python", "machine learning", "statistics", "sql", "data analysis"],
    nice: ["tensorflow", "pytorch", "deep learning", "nlp", "tableau"],
    resp: [
      "Explore data and build machine-learning models that solve business problems",
      "Clean, analyse and visualise large datasets",
      "Evaluate and deploy models, and monitor their performance",
      "Present findings and recommendations to non-technical stakeholders",
    ],
  },
  {
    key: "analyst", re: /data analyst|business analyst|\banalyst\b|bi developer|reporting/i, title: "Data Analyst",
    core: ["sql", "excel", "data analysis", "tableau", "statistics"],
    nice: ["power bi", "python", "communication"],
    resp: [
      "Collect, clean and analyse data to answer business questions",
      "Build dashboards and regular reports for stakeholders",
      "Spot trends and turn them into clear recommendations",
      "Work with teams to define and track key metrics",
    ],
  },
  {
    key: "uiux", re: /ui\s?\/?\s?ux|ux designer|ui designer|product designer|figma/i, title: "UI/UX Designer",
    core: ["ui/ux", "figma", "communication"],
    nice: ["photoshop", "illustrator", "html", "css", "problem solving"],
    resp: [
      "Research user needs and design intuitive flows, wireframes and prototypes",
      "Create polished, consistent interfaces and maintain the design system",
      "Collaborate with developers to get designs shipped accurately",
      "Test designs with real users and iterate on feedback",
    ],
  },
  {
    key: "graphic", re: /graphic|visual designer|brand designer|photoshop|illustrator/i, title: "Graphic Designer",
    core: ["graphic design", "photoshop", "illustrator", "communication"],
    nice: ["figma", "social media marketing", "teamwork"],
    resp: [
      "Create visual assets for digital and print campaigns",
      "Keep all designs consistent with the brand identity",
      "Turn briefs into creative concepts and deliver on deadlines",
      "Adapt designs for social media, web and marketing materials",
    ],
  },
  {
    key: "pm", re: /product manager|product owner|\bproduct\b/i, title: "Product Manager",
    core: ["product management", "roadmapping", "stakeholder management", "communication", "agile"],
    nice: ["data analysis", "scrum", "leadership"],
    resp: [
      "Own the product roadmap and prioritise work based on user and business value",
      "Write clear requirements and work closely with design and engineering",
      "Use data and user feedback to guide decisions",
      "Align stakeholders and track delivery of key releases",
    ],
  },
  {
    key: "marketing", re: /marketing|\bseo\b|digital market|growth|social media|content/i, title: "Digital Marketing Specialist",
    core: ["digital marketing", "seo", "content marketing", "social media marketing", "communication"],
    nice: ["growth marketing", "email marketing", "data analysis"],
    resp: [
      "Plan and run digital campaigns across search, social and email",
      "Create and optimise content to grow traffic and leads",
      "Track campaign performance and report on results",
      "Test new channels and ideas to improve conversion",
    ],
  },
  {
    key: "sales", re: /sales|business development|\bbd\b|account executive|lead generation/i, title: "Business Development Executive",
    core: ["sales", "business development", "communication", "leadership"],
    nice: ["stakeholder management", "project management", "excel"],
    resp: [
      "Find, qualify and win new clients and partnerships",
      "Build and maintain strong customer relationships",
      "Prepare proposals and negotiate deals",
      "Meet monthly and quarterly sales targets",
    ],
  },
  {
    key: "hr", re: /\bhr\b|human resources|recruit|talent acquisition/i, title: "HR Executive",
    core: ["hr", "communication", "leadership", "teamwork"],
    nice: ["project management", "excel", "problem solving"],
    resp: [
      "Manage hiring: sourcing, screening and coordinating interviews",
      "Onboard new employees and maintain employee records",
      "Support payroll, policies and employee engagement",
      "Advise managers on HR processes and compliance",
    ],
  },
  {
    key: "ops", re: /operations|supply chain|logistics|procurement|warehouse/i, title: "Operations Executive",
    core: ["operations", "supply chain", "logistics", "excel", "communication"],
    nice: ["business operations", "project management", "problem solving"],
    resp: [
      "Run day-to-day operations and keep processes efficient",
      "Coordinate suppliers, logistics and inventory",
      "Track KPIs and report on operational performance",
      "Find and fix bottlenecks across teams",
    ],
  },
  {
    key: "pmgr", re: /project manager|scrum master|delivery manager/i, title: "Project Manager",
    core: ["project management", "agile", "scrum", "communication", "leadership"],
    nice: ["stakeholder management", "problem solving", "teamwork"],
    resp: [
      "Plan projects, set milestones and keep delivery on schedule and budget",
      "Coordinate cross-functional teams and remove blockers",
      "Manage risks, scope changes and stakeholder expectations",
      "Report on progress to leadership",
    ],
  },
].map((r) => ({
  ...r,
  // Safety net: never suggest a skill the resume analyzer can't recognise.
  core: r.core.filter((s) => SKILL_TAXONOMY.includes(s)),
  nice: r.nice.filter((s) => SKILL_TAXONOMY.includes(s)),
}));

const DEFAULT_SALARY = {
  "Entry Level": { min: 50000, max: 100000 },
  "Mid-Senior": { min: 120000, max: 250000 },
  "Director/VP": { min: 300000, max: 600000 },
};

const findRole = (text) => ROLES.find((r) => r.re.test(text || ""));

// Keep the recruiter's own wording for the title ("React Developer") when they
// used a recognisable job-title noun, instead of always the generic role name.
const TITLE_NOUN = /((?:[a-z.+#/]+\s+){0,2}?(?:developer|engineer|designer|manager|specialist|analyst|executive|scientist|marketer))\b/i;
const TITLE_STOP = new Set(["a", "an", "the", "i", "need", "want", "hire", "hiring", "looking", "for", "to", "mujhe", "muja", "chahiye", "chayia", "ek", "new", "we", "are", "senior", "junior", "experienced", "fresh", "fresher"]);
const titleFromText = (text) => {
  const m = (text || "").match(TITLE_NOUN);
  if (!m) return null;
  const words = m[1].split(/\s+/).filter((w) => !TITLE_STOP.has(w.toLowerCase()) && !/^\d/.test(w));
  if (words.length < 2) return null;
  return words.map((w) => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(" ");
};

const roundTo = (n, step) => Math.round(n / step) * step;
const money = (n) => `Rs ${Number(n).toLocaleString("en-US")}`;

// "3 years", "fresher", "senior", "lead", "director"
const detectLevel = (text) => {
  const lower = (text || "").toLowerCase();
  if (/director|vp\b|head of|\bchief\b/.test(lower)) return "Director/VP";
  const years = lower.match(/(\d{1,2})\s*\+?\s*(?:years?|yrs?|saal)/);
  if (years) {
    const n = Number(years[1]);
    return n < 3 ? "Entry Level" : n < 8 ? "Mid-Senior" : "Director/VP";
  }
  if (/senior|\blead\b|experienced|mid[\s-]?level/.test(lower)) return "Mid-Senior";
  if (/fresh|entry|junior|intern|graduate/.test(lower)) return "Entry Level";
  return null;
};

const yearsText = (level) =>
  level === "Director/VP" ? "8+ years" : level === "Mid-Senior" ? "3–7 years" : "0–2 years";

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))];

// What similar, already-posted jobs on this platform actually ask for / pay.
const marketFor = async (role, level) => {
  let jobs = [];
  try {
    jobs = await Job.find({ isActive: true, title: role.re })
      .select("skillsRequired salaryMin salaryMax experienceLevel")
      .limit(200)
      .lean();
  } catch (e) {
    jobs = [];
  }

  const freq = new Map();
  jobs.forEach((j) =>
    (j.skillsRequired || []).forEach((s) => {
      const k = s.toLowerCase();
      if (SKILL_TAXONOMY.includes(k)) freq.set(k, (freq.get(k) || 0) + 1);
    })
  );
  const topSkills = [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s);

  const sameLevel = jobs.filter((j) => j.experienceLevel === level);
  const pool = (sameLevel.length >= 3 ? sameLevel : jobs).filter((j) => j.salaryMin > 0 && j.salaryMax > 0);
  let salary = null;
  if (pool.length >= 3) {
    const mins = pool.map((j) => j.salaryMin).sort((a, b) => a - b);
    const maxs = pool.map((j) => j.salaryMax).sort((a, b) => a - b);
    salary = {
      min: roundTo(percentile(mins, 0.25), 5000),
      max: roundTo(percentile(maxs, 0.75), 5000),
      samples: pool.length,
      sameLevel: sameLevel.length >= 3,
    };
  }
  return { count: jobs.length, topSkills, salary };
};

const pickSkills = (role, market, limit = 7) => {
  const out = [];
  const add = (s) => {
    if (s && !out.includes(s) && SKILL_TAXONOMY.includes(s)) out.push(s);
  };
  role.core.forEach(add);
  (market?.topSkills || []).slice(0, 4).forEach(add);
  role.nice.forEach(add);
  return out.slice(0, limit);
};

const buildDescription = ({ title, level, location, jobType, skills, role, company, salaryMin, salaryMax }) => {
  const lead = { "Entry Level": "motivated", "Mid-Senior": "experienced", "Director/VP": "senior" }[level] || "motivated";
  const where = location ? ` in ${location}` : "";
  const cn = company ? ` at ${company}` : "";
  const main = skills.slice(0, 4);
  const nice = skills.slice(4);
  const lines = [];
  lines.push("About the role");
  lines.push(`We are looking for a ${lead} ${title}${where}${cn}. This is a ${jobType || "Full-time"} position for someone who enjoys ownership, collaboration and delivering quality work.`);
  lines.push("");
  lines.push("What you'll do");
  role.resp.forEach((r) => lines.push(`• ${r}`));
  lines.push("");
  lines.push("What we're looking for");
  lines.push(`• ${yearsText(level)} of relevant experience`);
  if (main.length) lines.push(`• Solid hands-on skills in ${main.join(", ")}`);
  if (nice.length) lines.push(`• Nice to have: ${nice.join(", ")}`);
  lines.push("• Clear communication and the ability to work well in a team");
  lines.push("");
  lines.push("What we offer");
  if (salaryMin && salaryMax) lines.push(`• Competitive salary: ${money(salaryMin)} – ${money(salaryMax)} per month`);
  else lines.push("• Competitive salary based on experience");
  lines.push("• A supportive team and room to grow");
  lines.push("• Meaningful work with real impact");
  lines.push("");
  lines.push("How to apply");
  lines.push("Apply on Aurelius AI with your CV and a short cover letter telling us why you're a great fit.");
  return lines.join("\n");
};

const parseSkillsField = (v) =>
  (Array.isArray(v) ? v : String(v || "").split(","))
    .map((s) => String(s).trim().toLowerCase())
    .filter(Boolean);

const INTENTS = {
  description: /descri|\bjd\b|likh|write|draft|responsibilit|about the role/i,
  skills: /skill|requirement/i,
  salary: /salary|tankh|\bpay\b|package|compensation|range/i,
  title: /\btitle|naam|heading/i,
  review: /review|check|improve|better|behtar|theek|score|feedback|sahi/i,
  create: /need|hire|hiring|looking|chahiy|chayia|chahye|banao|create|new|post|required|vacancy/i,
};

const chips = (...pairs) => pairs.map(([label, message]) => ({ label, message }));

const MAIN_CHIPS = chips(
  ["Suggest skills", "suggest skills"],
  ["Write description", "write the job description"],
  ["Salary range", "what salary range should I offer"],
  ["Review my post", "review my job post"]
);

// @desc    Recruiter job-posting assistant
// @route   POST /api/assistant/recruiter
// @access  Private/Recruiter
const recruiterQuery = asyncHandler(async (req, res) => {
  const { message } = req.body;
  if (!message || !String(message).trim()) {
    res.status(400);
    throw new Error("Message is required");
  }
  const text = String(message).trim().slice(0, 500);

  // The current form values, sent by the client. Normalised to plain strings
  // so a null draft or a non-string field can't crash .trim() below.
  const rawDraft = req.body.draft && typeof req.body.draft === "object" ? req.body.draft : {};
  const draft = {};
  ["title", "location", "description", "jobType", "experienceLevel"].forEach((k) => {
    if (rawDraft[k] !== undefined && rawDraft[k] !== null) draft[k] = String(rawDraft[k]).slice(0, 8000);
  });
  if (rawDraft.skillsRequired !== undefined && rawDraft.skillsRequired !== null) {
    draft.skillsRequired = Array.isArray(rawDraft.skillsRequired) ? rawDraft.skillsRequired.map(String) : String(rawDraft.skillsRequired);
  }
  draft.salaryMin = Number(rawDraft.salaryMin) || 0;
  draft.salaryMax = Number(rawDraft.salaryMax) || 0;
  const lang = detectLang(text);

  const parsed = parseMessage(text);
  const role = findRole(text) || findRole(draft.title);
  // Only a known level may be used - DEFAULT_SALARY[level] is read below.
  const draftLevel = DEFAULT_SALARY[draft.experienceLevel] ? draft.experienceLevel : null;
  const level = detectLevel(text) || parsed.experienceLevel || draftLevel || "Entry Level";
  const jobType = parsed.jobType || (parsed.isRemote ? "Remote" : null) || draft.jobType || "Full-time";
  const location = parsed.location ? parsed.location.replace(/\b\w/g, (c) => c.toUpperCase()) : draft.location || "";
  const wantsDescription = INTENTS.description.test(text);
  const wantsSkills = INTENTS.skills.test(text);
  const wantsSalary = INTENTS.salary.test(text);
  const wantsTitle = INTENTS.title.test(text);
  const wantsReview = INTENTS.review.test(text) && !wantsDescription;
  const wantsCreate = INTENTS.create.test(text) || (role && !wantsDescription && !wantsSkills && !wantsSalary && !wantsTitle && !wantsReview);

  const company = await Company.findOne({ recruiter: req.user._id }).select("name").lean();
  const companyName = company?.name || "";
  const reply = (body) => res.json({ success: true, ...body });

  // ---- Review the post as it currently stands ----
  if (wantsReview && !(role && wantsCreate && !draft.title)) {
    const skills = parseSkillsField(draft.skillsRequired);
    const checks = [];
    let points = 0;
    const add = (ok, good, bad) => {
      checks.push(`${ok ? "✓" : "✕"} ${ok ? good : bad}`);
      if (ok) points += 1;
    };
    const descLen = (draft.description || "").trim().length;
    add((draft.title || "").trim().split(/\s+/).filter(Boolean).length >= 2, "Clear job title", tr(lang, "Title is missing or too vague (use e.g. “Senior React Developer”)", "Title nahi hai ya bohat aam hai (jaise “Senior React Developer” likhein)"));
    add(!!(draft.location || "").trim(), "Location added", tr(lang, "Add a location (or Remote)", "Location likhein (ya Remote)"));
    add(skills.length >= 3 && skills.length <= 10, `${skills.length} skills listed`, tr(lang, "List 3–10 skills so candidates can be matched properly", "3 se 10 skills likhein taake candidates sahi match hon"));
    const unknown = skills.filter((s) => !SKILL_TAXONOMY.includes(s));
    add(!unknown.length, "All skills are recognised by the matching engine", tr(lang, `These skills won't match any CV automatically: ${unknown.join(", ")}`, `In skills ka CV se auto match nahi hoga: ${unknown.join(", ")}`));
    add(descLen >= 300, "Description is detailed", tr(lang, "Description is short — add responsibilities, requirements and benefits", "Description chhoti hai — zimmedariyan, requirements aur benefits likhein"));
    add(Number(draft.salaryMin) > 0 && Number(draft.salaryMax) > 0, "Salary range shown", tr(lang, "Add a salary range — jobs without one don't appear in salary searches", "Salary range likhein — bina salary wali jobs salary search mein nahi aati"));

    const total = 6;
    const pct = Math.round((points / total) * 100);
    const r = role || findRole(draft.title);
    const patch = {};
    if (r && (!skills.length || skills.length < 3)) {
      const market = await marketFor(r, level);
      patch.skillsRequired = pickSkills(r, market).join(", ");
    }
    return reply({
      reply: `${tr(lang, "Post quality", "Post ka score")}: ${pct}/100\n\n${checks.join("\n")}`,
      patch: Object.keys(patch).length ? patch : undefined,
      suggestions: chips(["Write description", "write the job description"], ["Suggest skills", "suggest skills"], ["Salary range", "what salary range should I offer"]),
    });
  }

  // ---- No role known yet: ask ----
  if (!role) {
    if (wantsSalary || wantsSkills || wantsDescription || wantsTitle || wantsCreate) {
      return reply({
        reply: tr(
          lang,
          "Which role are you hiring for? Tell me the job (e.g. “React developer, 2 years, Lahore”) or type a title in the form first — then I can suggest skills, salary and write the description.",
          "Kis role ke liye hire kar rahe hain? Job batayein (jaise “React developer, 2 saal, Lahore”) ya form mein title likh dein — phir main skills, salary aur description bana dunga."
        ),
        suggestions: chips(["React developer", "I need a React developer, 2 years, Lahore"], ["UI/UX designer", "I need a UI/UX designer"], ["Digital marketer", "I need a digital marketing specialist"], ["Data analyst", "I need a data analyst"]),
      });
    }
    return reply({
      reply: tr(
        lang,
        "Hi! I'm your job-posting assistant. Tell me who you want to hire (e.g. “I need a Flutter developer, 3 years, Karachi”) and I'll fill the whole form for you — title, skills, salary and a ready-to-post description. Or ask me for one thing at a time.",
        "Assalam o Alaikum! Main aap ki job posting mein madad karunga. Batayein kis ko hire karna hai (jaise “Mujhe Flutter developer chahiye, 3 saal, Karachi”) — main poora form bhar dunga: title, skills, salary aur description. Ya ek ek cheez poochh sakte hain."
      ),
      suggestions: chips(["Hire a React developer", "I need a React developer, 2 years, Lahore"], ["Hire a designer", "I need a UI/UX designer"], ["Hire a marketer", "I need a digital marketing specialist"]),
    });
  }

  // ---- Role known: gather real market data, then answer ----
  const market = await marketFor(role, level);
  const baseTitle = titleFromText(text) || role.title;
  const title = wantsCreate || !draft.title ? (level === "Mid-Senior" && !/senior|lead/i.test(baseTitle) ? `Senior ${baseTitle}` : baseTitle) : draft.title;
  const draftSkills = parseSkillsField(draft.skillsRequired).filter((s) => SKILL_TAXONOMY.includes(s));
  const suggestedSkills = pickSkills(role, market);
  const skills = wantsCreate || !draftSkills.length ? suggestedSkills : draftSkills;
  const salary = market.salary || DEFAULT_SALARY[level];
  const salaryMin = Number(draft.salaryMin) > 0 && !wantsCreate && !wantsSalary ? Number(draft.salaryMin) : salary.min;
  const salaryMax = Number(draft.salaryMax) > 0 && !wantsCreate && !wantsSalary ? Number(draft.salaryMax) : salary.max;

  const salaryNote = market.salary
    ? tr(
        lang,
        `Based on ${market.salary.samples} similar ${market.salary.sameLevel ? level.toLowerCase() + " " : ""}jobs on Aurelius AI`,
        `Aurelius AI par ${market.salary.samples} milti julti jobs ke hisaab se`
      )
    : tr(lang, "A typical market range (no similar jobs on the platform yet to compare with)", "Aam market range (abhi platform par milti julti jobs nahi hain)");

  if (wantsSkills && !wantsCreate) {
    const fromMarket = market.topSkills.slice(0, 5);
    return reply({
      reply:
        `${tr(lang, "Suggested skills for", "In skills ki salah hai")} ${role.title}:\n\n${suggestedSkills.join(", ")}` +
        (fromMarket.length
          ? `\n\n${tr(lang, "Most requested in similar jobs here", "Is platform par milti julti jobs mein sab se zyada")}: ${fromMarket.join(", ")}`
          : "") +
        `\n\n${tr(lang, "These are all recognised by the CV matcher, so applicants are scored accurately.", "Ye sab CV matcher pehchanta hai, is liye applicants ka score sahi aata hai.")}`,
      patch: { skillsRequired: suggestedSkills.join(", ") },
      suggestions: chips(["Write description", "write the job description"], ["Salary range", "what salary range should I offer"]),
    });
  }

  if (wantsSalary && !wantsCreate) {
    return reply({
      reply: `${tr(lang, "Suggested salary", "Salary ki salah")}: ${money(salary.min)} – ${money(salary.max)} ${tr(lang, "per month", "mahana")}\n${salaryNote}.`,
      patch: { salaryMin: salary.min, salaryMax: salary.max },
      suggestions: chips(["Write description", "write the job description"], ["Suggest skills", "suggest skills"]),
    });
  }

  if (wantsTitle && !wantsCreate) {
    const alts = [...new Set([role.title, `${level === "Entry Level" ? "Junior" : "Senior"} ${role.title}`, `${role.title} (${skills[0] || "Remote"})`])];
    return reply({
      reply: `${tr(lang, "Title ideas", "Title ke options")}:\n\n${alts.map((t) => `• ${t}`).join("\n")}`,
      patch: { title: alts[0] },
      suggestions: chips(["Write description", "write the job description"]),
    });
  }

  const description = buildDescription({
    title,
    level,
    location: location || draft.location,
    jobType,
    skills,
    role,
    company: companyName,
    salaryMin,
    salaryMax,
  });

  if (wantsDescription && !wantsCreate) {
    return reply({
      reply: tr(
        lang,
        "Here's a ready-to-post description using your title, skills and salary. Click “Apply to form”, then tweak anything you like.",
        "Ye description aap ke title, skills aur salary ke hisaab se tayyar hai. “Apply to form” dabayein, phir jo marzi badal lein."
      ),
      preview: description,
      patch: { description },
      suggestions: chips(["Review my post", "review my job post"]),
    });
  }

  // ---- Full posting from a one-line brief ----
  const patch = {
    title,
    skillsRequired: skills.join(", "),
    experienceLevel: level,
    jobType,
    salaryMin,
    salaryMax,
    description,
  };
  if (location) patch.location = location;

  reply({
    reply:
      `${tr(lang, "Here's a complete draft for", "Poora draft tayyar hai:")} ${title}\n\n` +
      `• ${tr(lang, "Level", "Level")}: ${level} (${yearsText(level)})\n` +
      `• ${tr(lang, "Type", "Type")}: ${jobType}${location ? `\n• ${tr(lang, "Location", "Location")}: ${location}` : ""}\n` +
      `• ${tr(lang, "Skills", "Skills")}: ${skills.join(", ")}\n` +
      `• ${tr(lang, "Salary", "Salary")}: ${money(salaryMin)} – ${money(salaryMax)} (${salaryNote})\n\n` +
      tr(lang, "Click “Apply to form” to fill the page, then review and post.", "“Apply to form” dabayein — page bhar jayega, phir dekh kar post kar dein."),
    preview: description,
    patch,
    suggestions: chips(["Review my post", "review my job post"], ["Different salary", "what salary range should I offer"]),
  });
});

module.exports = { recruiterQuery };
