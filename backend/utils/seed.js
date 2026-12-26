/**
 * Seeds the database with demo accounts, two companies, and a wide range
 * of Pakistan-based job postings (PKR monthly salaries) so the frontend
 * has realistic data to browse immediately after setup.
 *
 * Usage: npm run seed
 */
const dotenv = require("dotenv");
dotenv.config();

const connectDB = require("../config/db");
const User = require("../models/User");
const Company = require("../models/Company");
const Job = require("../models/Job");
const Application = require("../models/Application");
const SavedJob = require("../models/SavedJob");
const Interview = require("../models/Interview");
const Message = require("../models/Message");
const Notification = require("../models/Notification");
const JobAlert = require("../models/JobAlert");
const Resume = require("../models/Resume");
const { removeFile, resumeFilePath } = require("./resumeStore");

// Primary recruiter + seeker demo accounts use real, reachable inboxes
// (via Gmail's "+" aliasing - ahmadali012+recruiter@gmail.com still lands in
// ahmadali012@gmail.com) so the forgot-password email flow can be tested
// end-to-end with a real inbox instead of a fake @demo.com address.
const DEMO_EMAILS = [
  "ahmadali012+recruiter@gmail.com", "recruiter2@demo.com", "recruiter3@demo.com",
  "recruiter4@demo.com", "recruiter5@demo.com", "ahmadali012@gmail.com", "admin@demo.com",
];

const run = async () => {
  await connectDB();

  console.log("Clearing existing demo data...");
  // Every job and company is replaced, so everything that hangs off them
  // (applications, interviews, chats, bookmarks) is cleared as well - leaving
  // those behind produced rows that pointed at jobs that no longer exist.
  await Promise.all([
    Job.deleteMany({}),
    Company.deleteMany({}),
    Application.deleteMany({}),
    SavedJob.deleteMany({}),
    Interview.deleteMany({}),
    Message.deleteMany({}),
  ]);
  await User.updateMany({ company: { $exists: true } }, { $unset: { company: 1 } });

  const demoUsers = await User.find({ email: { $in: DEMO_EMAILS } }).select("_id");
  const demoIds = demoUsers.map((u) => u._id);
  const demoResumes = await Resume.find({ user: { $in: demoIds } });
  demoResumes.forEach((r) => removeFile(resumeFilePath(r)));
  await Promise.all([
    Resume.deleteMany({ user: { $in: demoIds } }),
    Notification.deleteMany({ user: { $in: demoIds } }),
    JobAlert.deleteMany({ user: { $in: demoIds } }),
    User.deleteMany({ _id: { $in: demoIds } }),
  ]);

  console.log("Creating demo admin...");
  await User.create({
    name: "Platform Admin",
    email: "admin@demo.com",
    password: "password123",
    role: "admin",
  });

  console.log("Creating demo recruiters...");
  const recruiter1 = await User.create({
    name: "Ahmed Raza",
    email: "ahmadali012+recruiter@gmail.com",
    password: "password123",
    role: "recruiter",
  });
  const recruiter2 = await User.create({
    name: "Ayesha Khan",
    email: "recruiter2@demo.com",
    password: "password123",
    role: "recruiter",
  });
  const recruiter3 = await User.create({
    name: "Hamza Siddiqui",
    email: "recruiter3@demo.com",
    password: "password123",
    role: "recruiter",
  });
  const recruiter4 = await User.create({
    name: "Sana Malik",
    email: "recruiter4@demo.com",
    password: "password123",
    role: "recruiter",
  });
  const recruiter5 = await User.create({
    name: "Usman Tariq",
    email: "recruiter5@demo.com",
    password: "password123",
    role: "recruiter",
  });

  console.log("Creating demo job seeker...");
  await User.create({
    name: "Bilal Ahmed",
    email: "ahmadali012@gmail.com",
    password: "password123",
    role: "jobseeker",
    skills: ["react", "node.js", "mongodb", "javascript"],
  });

  console.log("Creating demo companies...");
  const aurelius = await Company.create({
    name: "Aurelius Tech Solutions",
    description: "A software house and AI engineering studio building intelligent products for the modern workforce, based in Lahore.",
    location: "Lahore, Pakistan",
    industry: "Information Technology",
    // Served from backend/assets/logos (see server.js), so demo companies
    // show a real mark instead of a letter badge.
    logo: "/logos/aurelius-tech-solutions.svg",
    recruiter: recruiter1._id,
  });
  await User.findByIdAndUpdate(recruiter1._id, { company: aurelius._id });

  const nimbus = await Company.create({
    name: "NimbusWorks",
    description: "A cloud infrastructure and DevOps consultancy helping startups scale reliably, based in Karachi.",
    location: "Karachi, Pakistan",
    industry: "Cloud Computing",
    logo: "/logos/nimbusworks.svg",
    recruiter: recruiter2._id,
  });
  await User.findByIdAndUpdate(recruiter2._id, { company: nimbus._id });

  const crestline = await Company.create({
    name: "Crestline Software",
    description: "A product engineering house building cloud and mobile platforms for clients across Pakistan and the Gulf, based in Islamabad.",
    location: "Islamabad, Pakistan",
    industry: "Information Technology",
    logo: "/logos/crestline-software.svg",
    recruiter: recruiter3._id,
  });
  await User.findByIdAndUpdate(recruiter3._id, { company: crestline._id });

  const meridian = await Company.create({
    name: "Meridian Analytics",
    description: "A data and AI consultancy helping enterprises turn raw data into decisions, based in Faisalabad.",
    location: "Faisalabad, Pakistan",
    industry: "Data & Analytics",
    logo: "/logos/meridian-analytics.svg",
    recruiter: recruiter4._id,
  });
  await User.findByIdAndUpdate(recruiter4._id, { company: meridian._id });

  const vantage = await Company.create({
    name: "Vantage Marketing Group",
    description: "A full-service growth marketing and operations agency for consumer brands across Pakistan, based in Multan.",
    location: "Multan, Pakistan",
    industry: "Marketing",
    logo: "/logos/vantage-marketing-group.svg",
    recruiter: recruiter5._id,
  });
  await User.findByIdAndUpdate(recruiter5._id, { company: vantage._id });

  console.log("Creating demo jobs...");
  await Job.insertMany([
    {
      title: "Senior AI Research Engineer",
      description: "Design and optimize large language model pipelines for enterprise search and personalization. Work closely with the applied research team to ship production ML systems.",
      location: "Lahore, Pakistan",
      skillsRequired: ["python", "machine learning", "tensorflow", "aws"],
      jobType: "Full-time",
      experienceLevel: "Mid-Senior",
      salaryMin: 250000,
      salaryMax: 400000,
      company: aurelius._id,
      recruiter: recruiter1._id,
    },
    {
      title: "Lead Product Designer",
      description: "Own the end-to-end product design process for our AI-driven recruitment dashboard, from research to high-fidelity prototypes.",
      location: "Remote",
      skillsRequired: ["figma", "ui/ux", "communication"],
      jobType: "Remote",
      experienceLevel: "Mid-Senior",
      salaryMin: 150000,
      salaryMax: 250000,
      company: aurelius._id,
      recruiter: recruiter1._id,
    },
    {
      title: "Full Stack Engineer (MERN)",
      description: "Build and ship features across our React front end and Node.js/MongoDB backend. Collaborate directly with design and product.",
      location: "Islamabad, Pakistan",
      skillsRequired: ["react", "node.js", "mongodb", "express"],
      jobType: "Full-time",
      experienceLevel: "Entry Level",
      salaryMin: 80000,
      salaryMax: 150000,
      company: aurelius._id,
      recruiter: recruiter1._id,
    },
    {
      title: "Frontend Engineer (React)",
      description: "Craft fast, accessible interfaces for our candidate-facing product using React and modern CSS. Work in a small, fast-moving team.",
      location: "Remote",
      skillsRequired: ["react", "javascript", "css", "html"],
      jobType: "Remote",
      experienceLevel: "Entry Level",
      salaryMin: 70000,
      salaryMax: 130000,
      company: nimbus._id,
      recruiter: recruiter2._id,
    },
    {
      title: "DevOps / Cloud Engineer",
      description: "Own our CI/CD pipelines and AWS infrastructure. Automate deployments and improve reliability across staging and production.",
      location: "Karachi, Pakistan",
      skillsRequired: ["aws", "docker", "kubernetes", "ci/cd"],
      jobType: "Full-time",
      experienceLevel: "Mid-Senior",
      salaryMin: 180000,
      salaryMax: 300000,
      company: nimbus._id,
      recruiter: recruiter2._id,
    },
    {
      title: "Backend Engineer (Node.js)",
      description: "Design and maintain REST APIs powering our core platform. Strong focus on performance, testing, and clean architecture.",
      location: "Karachi, Pakistan",
      skillsRequired: ["node.js", "express", "mongodb", "rest api"],
      jobType: "Full-time",
      experienceLevel: "Mid-Senior",
      salaryMin: 150000,
      salaryMax: 260000,
      company: nimbus._id,
      recruiter: recruiter2._id,
    },
    {
      title: "Data Analyst",
      description: "Turn raw product and hiring-funnel data into clear insights for leadership. SQL and dashboarding experience required.",
      location: "Faisalabad, Pakistan",
      skillsRequired: ["sql", "data analysis", "python"],
      jobType: "Full-time",
      experienceLevel: "Entry Level",
      salaryMin: 70000,
      salaryMax: 120000,
      company: aurelius._id,
      recruiter: recruiter1._id,
    },
    {
      title: "Machine Learning Intern",
      description: "Support the AI team with data labeling, model evaluation, and small research experiments. Great for students entering their final year.",
      location: "Remote",
      skillsRequired: ["python", "machine learning"],
      jobType: "Internship",
      experienceLevel: "Entry Level",
      salaryMin: 25000,
      salaryMax: 40000,
      company: aurelius._id,
      recruiter: recruiter1._id,
    },
    {
      title: "Digital Marketing Specialist",
      description: "Plan and run SEO and paid campaigns to grow our inbound candidate and recruiter pipeline.",
      location: "Remote",
      skillsRequired: ["seo", "digital marketing", "communication"],
      jobType: "Part-time",
      experienceLevel: "Entry Level",
      salaryMin: 50000,
      salaryMax: 90000,
      company: nimbus._id,
      recruiter: recruiter2._id,
    },
    {
      title: "Engineering Manager",
      description: "Lead a team of 6 engineers across our platform and AI squads. Balance hands-on technical guidance with people management.",
      location: "Lahore, Pakistan",
      skillsRequired: ["leadership", "project management", "node.js", "react"],
      jobType: "Full-time",
      experienceLevel: "Director/VP",
      salaryMin: 350000,
      salaryMax: 550000,
      company: aurelius._id,
      recruiter: recruiter1._id,
    },
    {
      title: "QA / Test Automation Engineer",
      description: "Build and maintain automated test suites across our web and API layers to keep releases reliable.",
      location: "Remote",
      skillsRequired: ["javascript", "rest api", "problem solving"],
      jobType: "Contract",
      experienceLevel: "Mid-Senior",
      salaryMin: 100000,
      salaryMax: 180000,
      company: nimbus._id,
      recruiter: recruiter2._id,
    },
    {
      title: "UI/UX Designer (Part-time)",
      description: "Support the design team with wireframes, prototypes, and design-system components for new candidate-facing features.",
      location: "Rawalpindi, Pakistan",
      skillsRequired: ["figma", "ui/ux"],
      jobType: "Part-time",
      experienceLevel: "Entry Level",
      salaryMin: 40000,
      salaryMax: 70000,
      company: aurelius._id,
      recruiter: recruiter1._id,
    },
    {
      title: "Junior Software Engineer",
      description: "Great first role for a fresh graduate — work across our stack with close mentorship from senior engineers.",
      location: "Bahawalpur, Pakistan",
      skillsRequired: ["javascript", "react", "mongodb"],
      jobType: "Full-time",
      experienceLevel: "Entry Level",
      salaryMin: 60000,
      salaryMax: 100000,
      company: aurelius._id,
      recruiter: recruiter1._id,
    },

    // --- Product ---
    {
      title: "Product Manager",
      description: "Own the roadmap for our recruiter-facing tools, from discovery through launch. Work daily with engineering, design, and customers.",
      location: "Karachi, Pakistan",
      skillsRequired: ["product management", "roadmapping", "communication", "agile"],
      jobType: "Full-time",
      experienceLevel: "Mid-Senior",
      salaryMin: 200000,
      salaryMax: 320000,
      company: nimbus._id,
      recruiter: recruiter2._id,
    },
    {
      title: "Associate Product Manager",
      description: "Support senior PMs with user research, writing specs, and tracking feature performance across our candidate app.",
      location: "Lahore, Pakistan",
      skillsRequired: ["product management", "data analysis", "communication"],
      jobType: "Full-time",
      experienceLevel: "Entry Level",
      salaryMin: 90000,
      salaryMax: 150000,
      company: aurelius._id,
      recruiter: recruiter1._id,
    },

    // --- Operations ---
    {
      title: "Operations Manager",
      description: "Run day-to-day agency operations — resourcing, vendor contracts, and process improvement — for a growing marketing team.",
      location: "Multan, Pakistan",
      skillsRequired: ["operations", "project management", "leadership", "excel"],
      jobType: "Full-time",
      experienceLevel: "Mid-Senior",
      salaryMin: 150000,
      salaryMax: 240000,
      company: vantage._id,
      recruiter: recruiter5._id,
    },
    {
      title: "HR & Operations Coordinator",
      description: "Handle onboarding, office operations, and HR coordination for a growing engineering team.",
      location: "Peshawar, Pakistan",
      skillsRequired: ["hr", "operations", "communication"],
      jobType: "Full-time",
      experienceLevel: "Entry Level",
      salaryMin: 60000,
      salaryMax: 100000,
      company: crestline._id,
      recruiter: recruiter3._id,
    },
    {
      title: "Supply Chain Analyst",
      description: "Analyze procurement and logistics data to cut costs and improve delivery times for retail clients.",
      location: "Sialkot, Pakistan",
      skillsRequired: ["supply chain", "logistics", "excel", "data analysis"],
      jobType: "Full-time",
      experienceLevel: "Entry Level",
      salaryMin: 70000,
      salaryMax: 120000,
      company: vantage._id,
      recruiter: recruiter5._id,
    },

    // --- Engineering / Cloud Computing ---
    {
      title: "Cloud Solutions Engineer",
      description: "Design multi-cloud infrastructure for enterprise clients and lead their migration to AWS and Azure.",
      location: "Gujranwala, Pakistan",
      skillsRequired: ["aws", "azure", "docker", "kubernetes", "cloud computing"],
      jobType: "Full-time",
      experienceLevel: "Mid-Senior",
      salaryMin: 190000,
      salaryMax: 310000,
      company: crestline._id,
      recruiter: recruiter3._id,
    },
    {
      title: "Site Reliability Engineer",
      description: "Keep production systems fast and reliable — on-call rotation, incident response, and infrastructure-as-code.",
      location: "Peshawar, Pakistan",
      skillsRequired: ["linux", "kubernetes", "monitoring", "aws", "terraform"],
      jobType: "Full-time",
      experienceLevel: "Mid-Senior",
      salaryMin: 200000,
      salaryMax: 320000,
      company: crestline._id,
      recruiter: recruiter3._id,
    },
    {
      title: "Mobile App Engineer (Flutter)",
      description: "Build and ship our cross-platform mobile app used by thousands of job seekers across Pakistan.",
      location: "Hyderabad, Pakistan",
      skillsRequired: ["flutter", "dart", "rest api", "git"],
      jobType: "Full-time",
      experienceLevel: "Entry Level",
      salaryMin: 90000,
      salaryMax: 160000,
      company: crestline._id,
      recruiter: recruiter3._id,
    },
    {
      title: "Backend Engineer (Python/Django)",
      description: "Build and scale the APIs behind our analytics platform, working closely with the data science team.",
      location: "Faisalabad, Pakistan",
      skillsRequired: ["python", "django", "postgresql", "rest api"],
      jobType: "Full-time",
      experienceLevel: "Mid-Senior",
      salaryMin: 160000,
      salaryMax: 270000,
      company: meridian._id,
      recruiter: recruiter4._id,
    },

    // --- Data & AI ---
    {
      title: "Data Scientist",
      description: "Build predictive models and dashboards that directly inform client decisions. Strong statistics background required.",
      location: "Quetta, Pakistan",
      skillsRequired: ["python", "machine learning", "statistics", "sql", "data science"],
      jobType: "Full-time",
      experienceLevel: "Mid-Senior",
      salaryMin: 180000,
      salaryMax: 300000,
      company: meridian._id,
      recruiter: recruiter4._id,
    },
    {
      title: "BI / Reporting Analyst",
      description: "Build and maintain dashboards in Power BI and Tableau to track client KPIs across industries.",
      location: "Sukkur, Pakistan",
      skillsRequired: ["tableau", "power bi", "sql", "data analysis"],
      jobType: "Full-time",
      experienceLevel: "Entry Level",
      salaryMin: 75000,
      salaryMax: 130000,
      company: meridian._id,
      recruiter: recruiter4._id,
    },

    // --- Design ---
    {
      title: "Graphic Designer",
      description: "Create campaign creative, social assets, and brand collateral for a roster of consumer clients.",
      location: "Sukkur, Pakistan",
      skillsRequired: ["graphic design", "photoshop", "illustrator"],
      jobType: "Full-time",
      experienceLevel: "Entry Level",
      salaryMin: 55000,
      salaryMax: 95000,
      company: vantage._id,
      recruiter: recruiter5._id,
    },
    {
      title: "Product Designer",
      description: "Design end-to-end flows for our hiring platform, from low-fidelity sketches to polished, tested prototypes.",
      location: "Islamabad, Pakistan",
      skillsRequired: ["figma", "ui/ux", "communication"],
      jobType: "Full-time",
      experienceLevel: "Mid-Senior",
      salaryMin: 160000,
      salaryMax: 260000,
      company: crestline._id,
      recruiter: recruiter3._id,
    },

    // --- Marketing ---
    {
      title: "Content Marketing Strategist",
      description: "Plan and write content across blog, email, and social that grows our client's qualified audience.",
      location: "Sargodha, Pakistan",
      skillsRequired: ["content marketing", "seo", "communication"],
      jobType: "Full-time",
      experienceLevel: "Entry Level",
      salaryMin: 60000,
      salaryMax: 100000,
      company: vantage._id,
      recruiter: recruiter5._id,
    },
    {
      title: "Growth Marketing Manager",
      description: "Own paid and organic acquisition channels for client campaigns, from strategy through reporting.",
      location: "Multan, Pakistan",
      skillsRequired: ["growth marketing", "digital marketing", "seo", "data analysis"],
      jobType: "Full-time",
      experienceLevel: "Mid-Senior",
      salaryMin: 150000,
      salaryMax: 250000,
      company: vantage._id,
      recruiter: recruiter5._id,
    },
    {
      title: "Business Development Associate",
      description: "Identify and close new client partnerships for our growing engineering consultancy.",
      location: "Islamabad, Pakistan",
      skillsRequired: ["sales", "business development", "communication"],
      jobType: "Full-time",
      experienceLevel: "Entry Level",
      salaryMin: 70000,
      salaryMax: 120000,
      company: crestline._id,
      recruiter: recruiter3._id,
    },
  ]);

  // Demo accounts are ready to use - no email verification step.
  await User.updateMany({ email: { $in: DEMO_EMAILS } }, { $set: { emailVerified: true } });

  console.log("Seed complete!");
  console.log("Demo logins (password: password123):");
  console.log("  Admin: admin@demo.com");
  console.log("  Recruiter: ahmadali012+recruiter@gmail.com (Aurelius Tech Solutions - Lahore) - real inbox, for testing password reset");
  console.log("  Recruiter: recruiter2@demo.com (NimbusWorks - Karachi)");
  console.log("  Recruiter: recruiter3@demo.com (Crestline Software - Islamabad)");
  console.log("  Recruiter: recruiter4@demo.com (Meridian Analytics - Faisalabad)");
  console.log("  Recruiter: recruiter5@demo.com (Vantage Marketing Group - Multan)");
  console.log("  Job Seeker: ahmadali012@gmail.com - real inbox, for testing password reset");
  process.exit(0);
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
