/**
 * Aurelius AI - Resume Intelligence Engine
 *
 * This module implements the "AI Module" described in the SRS/SDD:
 *  - extractText()          -> pulls raw text out of an uploaded PDF/DOC resume
 *  - analyzeResume()        -> extracts skills, scores the resume, generates suggestions
 *  - matchJobs()             -> ranks open jobs against a seeker's skill set
 *
 * The skill taxonomy below can be extended freely; it drives both resume
 * analysis and job recommendation matching so the two stay consistent.
 */

const SKILL_TAXONOMY = [
  "javascript", "typescript", "python", "java", "c++", "c#", "php", "go", "rust",
  "react", "react.js", "next.js", "vue", "angular", "redux", "html", "css", "tailwind",
  "node.js", "node", "express", "express.js", "django", "flask", "spring boot", "laravel",
  "mongodb", "mysql", "postgresql", "sql", "firebase", "redis",
  "aws", "azure", "gcp", "docker", "kubernetes", "ci/cd", "git", "github",
  "machine learning", "deep learning", "nlp", "tensorflow", "pytorch", "data analysis",
  "rest api", "graphql", "microservices", "agile", "scrum",
  "project management", "communication", "leadership", "problem solving", "teamwork",
  "ui/ux", "figma", "photoshop", "illustrator", "graphic design", "seo", "digital marketing",
  "content marketing", "social media marketing", "growth marketing", "email marketing",
  "cloud computing", "terraform", "linux", "networking", "monitoring",
  "product management", "roadmapping", "stakeholder management",
  "operations", "supply chain", "logistics", "business operations", "hr",
  "sales", "business development", "data science", "statistics", "excel", "tableau", "power bi",
  "flutter", "dart", "swift", "kotlin", "android", "ios",
];

const { analyzeExperience } = require("./experienceAnalyzer");

const DOCX_MIME ="application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// Best-effort printable-text read, used for legacy binary .doc files (and as
// a last resort if a parser fails).
const rawText = (fileBuffer) => fileBuffer.toString("latin1").replace(/[^\x20-\x7E\n]/g, " ").replace(/ {2,}/g, " ");

const extractText = async (fileBuffer, fileType) => {
  if (fileType === "application/pdf") {
    try {
      const pdfParse = require("pdf-parse");
      const data = await pdfParse(fileBuffer);
      return data.text || "";
    } catch (err) {
      console.error("PDF text extraction failed:", err.message);
      return "";
    }
  }
  if (fileType === DOCX_MIME) {
    // A .docx is a zipped XML package - reading the raw bytes yields almost
    // no usable text, so use a real parser.
    try {
      const mammoth = require("mammoth");
      const { value } = await mammoth.extractRawText({ buffer: fileBuffer });
      return value || "";
    } catch (err) {
      console.error("DOCX text extraction failed:", err.message);
      return "";
    }
  }
  // Legacy .doc (binary Word 97-2003): no lightweight parser available, so
  // fall back to pulling out the printable characters.
  return rawText(fileBuffer);
};

// Matches a skill as a whole token. A plain \b...\b doesn't work for skills
// that start or end with a symbol ("c++", "c#", ".net") because \b needs a
// word character on one side - so "c++" could never be detected. Lookarounds
// on "not a letter/digit" work for every entry in the taxonomy.
const skillRegex = (skill) =>
  new RegExp(`(?<![a-z0-9])${skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z0-9+#])`, "i");

const SKILL_PATTERNS = SKILL_TAXONOMY.map((skill) => ({ skill, re: skillRegex(skill) }));

const extractSkills = (text = "") => {
  const lowerText = String(text).toLowerCase();
  return SKILL_PATTERNS.filter(({ re }) => re.test(lowerText)).map(({ skill }) => skill);
};

const calculateScore = (text, skills) => {
  let score = 0;

  // Skill breadth (up to 45 points)
  score += Math.min(skills.length * 4, 45);

  // Length / substance (up to 20 points)
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  score += Math.min(Math.round(wordCount / 30), 20);

  // Key resume sections present (up to 25 points)
  const sectionKeywords = ["experience", "education", "project", "skill", "certificat"];
  const sectionsFound = sectionKeywords.filter((kw) => text.toLowerCase().includes(kw));
  score += sectionsFound.length * 5;

  // Quantified achievements bonus (up to 10 points)
  const numberMatches = text.match(/\b\d+%|\b\d+\+|\$\d+/g) || [];
  score += Math.min(numberMatches.length * 2, 10);

  return Math.max(0, Math.min(100, Math.round(score)));
};

const generateSuggestions = (text, skills, score, experience) => {
  const suggestions = [];
  const lowerText = text.toLowerCase();

  if (skills.length < 5) {
    suggestions.push("Add more relevant technical and soft skills to widen your keyword match.");
  }
  if (!lowerText.includes("experience")) {
    suggestions.push("Include a clearly labeled 'Experience' section with your work history.");
  }
  if (experience) {
    if (experience.source === "none" && lowerText.includes("experience")) {
      suggestions.push("Add start and end dates to every job and internship (e.g. 'Jan 2024 – Present') so recruiters and our matcher can see how much experience you have.");
    } else if (experience.source === "stated") {
      suggestions.push("You mention your years of experience but no dates - list each role with its dates (e.g. 'Mar 2021 – Jun 2023').");
    }
    if (experience.projects === 0) {
      suggestions.push("Add a 'Projects' section with 2–3 projects (what you built and the tech used) - especially valuable for entry-level roles.");
    }
    if (!experience.current && experience.recencyMonths != null && experience.recencyMonths > 12) {
      suggestions.push("Your most recent role ended over a year ago - add any recent work, freelancing, courses or projects to show you're active.");
    }
  }
  if (!lowerText.includes("education")) {
    suggestions.push("Add an 'Education' section listing your degree(s) and institution(s).");
  }
  if (!(text.match(/\b\d+%|\b\d+\+|\$\d+/g) || []).length) {
    suggestions.push("Quantify your achievements with numbers or percentages (e.g. 'improved performance by 30%').");
  }
  if (text.split(/\s+/).filter(Boolean).length < 150) {
    suggestions.push("Your resume looks short — expand on your responsibilities and accomplishments.");
  }
  if (score >= 80 && suggestions.length === 0) {
    suggestions.push("Strong resume! Consider tailoring your skills section per job to boost keyword matches further.");
  }
  if (suggestions.length === 0) {
    suggestions.push("Keep your resume updated with your most recent projects and certifications.");
  }
  return suggestions;
};

const analyzeResume = async (fileBuffer, fileType) => {
  const text = await extractText(fileBuffer, fileType);
  const skills = extractSkills(text);
  const score = calculateScore(text, skills);
  // Work history: years, jobs, internships, projects, recency (experienceAnalyzer.js).
  const experience = analyzeExperience(text);
  const suggestions = generateSuggestions(text, skills, score, experience);
  return { extractedText: text, extractedSkills: skills, score, suggestions, experience };
};

// Ranks a list of Job documents by overlap with the seeker's skill set
const matchJobs = (jobs, seekerSkills = []) => {
  const normalizedSeekerSkills = new Set(seekerSkills.map((s) => String(s).toLowerCase()));

  const scored = jobs.map((job) => {
    const jobSkills = (job.skillsRequired || []).map((s) => String(s).toLowerCase());
    const overlap = jobSkills.filter((s) => normalizedSeekerSkills.has(s));
    const matchScore = jobSkills.length
      ? Math.round((overlap.length / jobSkills.length) * 100)
      : 0;
    return { job, matchScore, matchedSkills: overlap };
  });

  return scored
    .filter((entry) => entry.matchScore > 0)
    .sort((a, b) => b.matchScore - a.matchScore);
};

// Scores a single candidate against one job - this is what powers the
// recruiter's "AI ranked applicants" list. Combines the seeker's profile
// skills with whatever was extracted from their resume, so a candidate who
// only filled in their profile (no resume yet) can still be ranked.
const scoreApplicant = (job, seekerSkills = [], resumeSkills = []) => {
  const jobSkills = (job?.skillsRequired || []).map((s) => String(s).toLowerCase());
  const combined = new Set([...seekerSkills, ...resumeSkills].map((s) => String(s).toLowerCase()));

  const matchedSkills = jobSkills.filter((s) => combined.has(s));
  const missingSkills = jobSkills.filter((s) => !combined.has(s));
  const matchScore = jobSkills.length ? Math.round((matchedSkills.length / jobSkills.length) * 100) : 0;

  return { matchScore, matchedSkills, missingSkills };
};

module.exports = {
  extractText,
  extractSkills,
  calculateScore,
  generateSuggestions,
  analyzeResume,
  matchJobs,
  scoreApplicant,
  skillRegex,
  SKILL_TAXONOMY,
};
