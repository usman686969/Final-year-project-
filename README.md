# Aurelius AI — AI Smart Job Portal System

A full-stack **MERN** (MongoDB, Express.js, React.js, Node.js) job portal that
connects job seekers and recruiters through an AI-powered resume analyzer and
job recommendation engine.

This project is the implementation of the **Software Requirements
Specification (SRS)** and **Software Design Description (SDD)** prepared for
the final year BS Computer Science project at **The Islamia University of
Bahawalpur**, Department of Computer Science, by **Usman Khalid
(S23BDOCS1M01075)**, supervised by **Ms. Fatima Yousaf**.

---

## ✨ Key Features

| Module | Description |
|---|---|
| **Authentication** | Secure registration & login for Job Seekers and Recruiters, JWT-based sessions, bcrypt password hashing, **email verification** (accounts activate via an emailed link) |
| **Real-time** | Chat messages and notifications are pushed instantly over **socket.io** (authenticated with the same JWT); slow polling remains only as a fallback |
| **Job Search & Filtering** | Search jobs by title, location, skills, and job type |
| **Apply for Job** | Seekers apply with an uploaded resume; duplicate applications are blocked |
| **AI Resume Analyzer** | Extracts text from PDF/DOC/DOCX resumes, detects skills, generates a 0–100 score, and gives improvement suggestions |
| **AI Job Recommendations** | Ranks open jobs against a seeker's skill set / resume for personalized matches |
| **Company Management** | Recruiters create & update a company profile before posting jobs |
| **Job Management** | Recruiters create, edit, and delete job postings |
| **Application Management** | Recruiters review applicants, **view/download the applicant's actual CV**, and accept/reject applications |
| **AI Job Assistant** | A floating chat widget (bottom-right, on every page) where users describe what they want in plain language and get matching jobs back instantly — understands Pakistani cities and "remote" |
| **Profile Pictures** | Job seekers can upload a profile photo (shown in the navbar and to recruiters reviewing their application); recruiters can upload a company logo (shown on job cards, job details, and the company page) |
| **Admin Panel** | A third role with full platform oversight: view stats, edit or delete any company, activate/deactivate or delete any job, and activate/deactivate or delete any user account |
| **Dashboards** | Separate, role-based dashboards for Job Seekers and Recruiters |

---

## 🏗️ Architecture

The system follows the client-server, modular MERN architecture described in
the SDD:

```
 React (Client)  ──REST/JSON──▶  Express API (Server)  ──▶  MongoDB (Data)
                                        │
                                        ▼
                                  AI Resume Engine
                          (text extraction, skill matching,
                           scoring, suggestions, job ranking)
```

## 📁 Project Structure

```
aurelius-ai-job-portal/
├── backend/                  # Express REST API
│   ├── config/db.js          # MongoDB connection
│   ├── models/                # User, Company, Job, Resume, Application, Interview,
│   │                          # Message, Notification, SavedJob, JobAlert
│   ├── controllers/           # Business logic per module
│   ├── routes/                 # Express routers
│   ├── middleware/             # auth, error handling, file upload
│   ├── utils/
│   │   ├── generateToken.js    # JWT helper
│   │   ├── resumeAnalyzer.js   # AI Module (skill extraction, scoring, matching)
│   │   ├── resumeStore.js      # Resume file/document lifecycle
│   │   ├── cleanup.js          # Cascading deletes (jobs, companies, users)
│   │   ├── notify.js           # In-app notifications + emails, job alerts
│   │   ├── text.js             # Regex escaping, input coercion, job categories
│   │   └── seed.js             # Demo data seeder
│   ├── uploads/resumes/        # Legacy local resumes
│   ├── uploads/images/         # Legacy local images
│   ├── .env.example            # Copy to .env
│   ├── server.js               # App entry point
│   └── package.json
│
├── frontend/                  # React (Vite) client
│   ├── src/
│   │   ├── api/axios.js        # Axios instance + auth interceptor
│   │   ├── context/AuthContext.jsx
│   │   ├── components/         # Navbar, Footer, JobCard, ProtectedRoute, Loader
│   │   ├── pages/               # Home, Login, Register, Dashboards, etc.
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css            # Design system (Aurelius AI brand)
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
│
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** v22 or later
- **MongoDB** running locally (or a MongoDB Atlas connection string)
- npm

### 1. Clone / extract the project
```bash
cd aurelius-ai-job-portal
```

### 2. Backend setup
```bash
cd backend
npm install
cp .env.example .env
# edit .env and set MONGO_URI and JWT_SECRET
npm run dev          # starts the API on http://localhost:5000
```

Optional — seed demo data (1 admin, 5 recruiters with 5 companies, 1 job seeker, and 28 job postings across engineering, design, data, product, marketing and operations, based in Pakistani cities with PKR/month salaries):
```bash
npm run seed
```
> ⚠️ The seed **replaces all jobs and companies** in the database (and the
> applications, interviews, chats and bookmarks attached to them). Run it on
> a development database only.

Demo logins after seeding (all use password `password123`):
- Admin: `admin@demo.com` → lands on the Admin Panel (`/admin/dashboard`)
- Recruiter: `ahmadali012+recruiter@gmail.com` (Aurelius Tech Solutions) — a real inbox via Gmail "+" aliasing, so forgot-password emails can be tested end-to-end
- Recruiters: `recruiter2@demo.com` … `recruiter5@demo.com` (NimbusWorks, Crestline Software, Meridian Analytics, Vantage Marketing Group)
- Job Seeker: `ahmadali012@gmail.com` — real inbox, same reason

> Note: there's no public sign-up for the admin role on purpose — admin
> accounts are only created via the seed script (or directly in the
> database), the same way most real platforms keep admin access separate
> from self-service registration.

### 3. Frontend setup
Open a new terminal:
```bash
cd frontend
npm install
cp .env.example .env
npm run dev           # starts the client on http://localhost:5173
```

### 4. Google Sign-In (optional but supported)
Both the Login and Register pages have a working **"Continue with Google"**
button (email/password auth works fully without this step — Google sign-in
is an addition, not a requirement).

1. Go to the [Google Cloud Console](https://console.cloud.google.com/apis/credentials).
2. Create an **OAuth client ID** of type **Web application**.
3. Under **Authorized JavaScript origins**, add:
   - `http://localhost:5173` (dev)
   - your production frontend URL, once deployed
4. Copy the generated **Client ID** into both:
   - `backend/.env` → `GOOGLE_CLIENT_ID=...`
   - `frontend/.env` → `VITE_GOOGLE_CLIENT_ID=...` (same value)
5. Restart both servers.

How it works: the frontend uses Google Identity Services to get a signed
Google ID token, sends it to `POST /api/auth/google`, and the backend
verifies it with `google-auth-library` before issuing a normal Aurelius AI
JWT. If the Google email already has an account (e.g. registered with a
password), it's linked automatically; if it's a new email, an account is
created with the role selected on the Register page (defaults to Job Seeker
on the Login page). If the client ID isn't configured, the button shows a
clear disabled state instead of failing silently.

The Vite dev server proxies `/api` and `/uploads` requests to the backend
automatically (see `vite.config.js`), so with `VITE_API_URL=/api` (the
default in `.env.example`) no extra CORS configuration is needed in
development — and the site also works when opened from a phone on the same
Wi-Fi.

### 5. Build for production
```bash
cd frontend
npm run build         # outputs static files to frontend/dist
```

### Vercel Blob uploads

Create two Vercel Blob stores. Set these environment variables on the backend
project only, using each store's read-write token. Redeploy after configuration.
For local uploads set the same keys in the ignored backend/.env file.

| Backend variable | Store access | Folder |
| --- | --- | --- |
| RESUME_BLOB_READ_WRITE_TOKEN | Private | resumes/ |
| IMAGE_BLOB_READ_WRITE_TOKEN | Public | profile-pictures/ and company-logos/ |

Multer buffers each upload in memory. MongoDB stores the returned URL in
Resume.filePath, User.profilePicture or Company.logo. The API checks application
ownership before fetching a private CV. Existing local records still require
their original files. Re-upload or migrate those separately before retiring
the old server. Keep the original resume IDs when moving application attachments.

### Hosting

Serve `frontend/dist` with any static host (Vercel, Netlify, Nginx) and
deploy `backend/` to a Node host (Render, Railway, EC2, etc.), pointing
`VITE_API_URL` at your deployed API URL.

---

## 🔌 API Overview

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Register job seeker or recruiter |
| POST | `/api/auth/login` | Public | Login, returns JWT (403 `EMAIL_NOT_VERIFIED` until the email is confirmed) |
| POST | `/api/auth/verify-email/:token` | Public | Confirm an email address from the emailed link (signs the user in) |
| POST | `/api/auth/resend-verification` | Public | Send a new verification link |
| GET | `/api/auth/me` | Private | Get current user profile |
| POST | `/api/companies` | Recruiter | Create company profile |
| GET | `/api/jobs` | Public | Search/filter jobs |
| POST | `/api/jobs` | Recruiter | Create job posting |
| GET | `/api/jobs/recommendations` | Job Seeker | AI-ranked job matches |
| POST | `/api/resumes/upload` | Job Seeker | Upload resume + run AI analysis |
| POST | `/api/applications` | Job Seeker | Apply for a job |
| PUT | `/api/applications/:id/status` | Recruiter | Accept/reject an application |
| GET | `/api/applications/:id/resume` | Recruiter | View/download the applicant's CV for one of the recruiter's own job postings |
| GET | `/api/applications/status/:jobId` | Job Seeker | Check whether the logged-in seeker has already applied to a specific job |
| POST | `/api/auth/me/avatar` | Private | Upload/replace the logged-in user's profile picture |
| POST | `/api/companies/logo` | Recruiter | Upload/replace the recruiter's company logo |
| GET | `/api/admin/stats` | Admin | Platform-wide counts (users, companies, jobs, applications) |
| GET/PUT/DELETE | `/api/admin/users`, `/api/admin/users/:id/status`, `/api/admin/users/:id` | Admin | List, activate/deactivate, or delete any user |
| GET/PUT/DELETE | `/api/admin/companies`, `/api/admin/companies/:id` | Admin | List, edit, or delete any company (cascades to its jobs) |
| GET/PUT/DELETE | `/api/admin/jobs`, `/api/admin/jobs/:id/status`, `/api/admin/jobs/:id` | Admin | List, activate/deactivate, or delete any job |
| POST | `/api/assistant/query` | Public | AI job-finder assistant — parses a natural-language message and returns matching jobs |

Full route definitions are in `backend/routes/`.

---

## 🧠 How the AI Resume Analyzer Works

`backend/utils/resumeAnalyzer.js` implements the AI module described in the
SDD's Component Design section:

1. **`extractText()`** — parses PDF resumes with `pdf-parse` and DOCX resumes
   with `mammoth` (legacy binary DOC files use a best-effort text fallback).
2. **`extractSkills()`** — matches extracted text against a configurable
   skill taxonomy (technical + soft skills), including symbol skills such as
   `C++` and `C#`.
3. **`calculateScore()`** — scores the resume out of 100 based on skill
   breadth, resume length, presence of key sections (experience, education,
   skills, certifications), and quantified achievements.
4. **`generateSuggestions()`** — produces actionable, rule-based feedback.
5. **`matchJobs()`** — ranks open job postings by skill overlap with the
   seeker's profile/resume for the recommendation engine.

This is a self-contained, dependency-light implementation that satisfies the
functional requirements (FR8/FR9) without requiring a paid external AI API —
it can be swapped for a call to an LLM API later without changing any other
part of the system, since the controller only depends on the module's
exported function signatures.

---

## 📱 Responsive Design
The entire frontend adapts down to small phone screens: the navbar
collapses into an animated hamburger menu, the hero/stats/job grids
restack into single columns, dashboard sidebars become a horizontal
scroll strip, and forms drop from multi-column to single-column layouts
below ~640px width. Test it by resizing your browser or opening dev
tools' device toolbar (Ctrl+Shift+M / Cmd+Shift+M).

## 🛡️ Security Notes
- Passwords are hashed with bcrypt (never stored in plain text)
- JWT tokens expire after 7 days by default (configurable via `.env`)
- `helmet` and rate limiting are enabled on auth, password-reset and assistant routes
- CORS only allows the origins listed in `CLIENT_URL` (plus localhost / LAN addresses in development)
- File uploads are restricted to PDF/DOC/DOCX (4MB) and JPG/PNG/WEBP images (2MB); failed uploads are deleted
- Resumes are **not** publicly served — only the recruiter of the job a
  candidate applied to can download that CV (`GET /api/applications/:id/resume`)
- All user input used in searches is regex-escaped (no ReDoS / injection), and
  request bodies are type-checked so object payloads can't reach queries
- User-entered text in emails is HTML-escaped
- Google sign-in only links accounts whose Google email is verified
- Role-based route guards prevent job seekers from accessing recruiter-only
  endpoints and vice versa
- Deleting a job, company or user cascades cleanly (no orphaned records);
  candidates keep a record of applications to deleted jobs

## 📌 Notes for Your Defense / Demo
- This implementation covers all functional requirements listed in Section
  3.2 of the SRS (FR1–FR12 in the SDD's Requirements Matrix).
- The database schema mirrors the Logical Database Requirements table in
  Section 3.7 of the SRS.
- Screens correspond to the wireframes in Section 6.2 of the SDD (Home,
  Login/Register, Job Seeker Dashboard, Recruiter Dashboard, Resume Analyzer,
  Job Search & Filter).

---

## 🩹 Troubleshooting

**`E11000 duplicate key error ... index: username_1 dup key: { username: null }`**
This app's `User` model has no `username` field, so this error means your
`MONGO_URI` isn't pointing at a dedicated database — it's defaulting to a
shared `test` database (common on a reused Atlas cluster) that already has a
leftover unique index from a different project. Fastest fix — run the
included repair script, which connects with your current `MONGO_URI` and
drops the stray index automatically:
```bash
npm run fix-index
npm run seed
```
For a permanent fix so this never happens again, also add an explicit
database name to your connection string, right after `.net/` and before the
`?` query params:
```
mongodb+srv://<user>:<pass>@cluster.mongodb.net/aurelius_ai_job_portal?retryWrites=true&w=majority
```

**`EADDRINUSE: address already in use :::5000`**
Another process (often a previous `npm run dev` still running in another
terminal) is already using port 5000.
- Windows: `netstat -ano | findstr :5000` → `taskkill /PID <pid> /F`
- macOS/Linux: `lsof -i :5000` → `kill -9 <pid>`

Or just change `PORT` in `backend/.env` to something else (e.g. `5050`) and
update `VITE_API_URL` / the Vite proxy target in `frontend` to match.

**`MongoDB connection error: querySrv ECONNREFUSED _mongodb._tcp.<cluster>.mongodb.net`**
This is a DNS/network issue reaching Atlas, not a bug in the app — your
computer can't resolve the special DNS record that `mongodb+srv://` needs.
Try, in order:
1. Confirm you have an active internet connection right now.
2. Double-check `MONGO_URI` in `backend/.env` has no typos (copy it fresh
   from Atlas → Connect → Drivers).
3. Switch networks — try a mobile hotspot instead of Wi-Fi, or change your
   DNS to `8.8.8.8` / `1.1.1.1`. Some ISPs, campus, and office networks
   block the SRV DNS lookups this connection format relies on.
4. In Atlas → Network Access, make sure your current IP is allowed
   (or temporarily add `0.0.0.0/0` while testing).
5. If it still fails, get the **non-SRV** connection string instead: Atlas
   → Connect → Drivers → "older version" gives you one starting with
   `mongodb://` and listing multiple hosts explicitly — this skips the SRV
   DNS lookup entirely and works on networks that block it.

---

## 📄 License
This project was built for academic purposes as part of a BS Computer
Science final year project.

## New in this version
- In-app notification bell (+ email) for applications, status changes, interviews and job alerts
- Saved jobs and keyword/location/type job alerts (job seekers)
- Interview scheduling: recruiter proposes up to 3 slots, candidate confirms or asks to reschedule
- Chat between recruiter and candidate, unlocked only after a shortlist (spam-free), max 5 unanswered messages
- Rich public company page: hiring-for summary (roles, types, locations, skills in demand), team members, values, tech stack
- Recruiter analytics: views, funnel, 14-day trend, per-job conversion, top applicant skills

## Deploying (free tier)
1. **Database**: MongoDB Atlas free cluster -> copy the connection string.
2. **Backend** (Render "Web Service", root `backend`, build `npm install`, start `node server.js`). Env vars: `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL` (your frontend URL), optional `SMTP_HOST/PORT/USER/PASS`, `GOOGLE_CLIENT_ID`.
3. **Frontend** (Vercel/Netlify, root `frontend`, build `npm run build`, output `dist`). Env var: `VITE_API_URL` = `https://<your-backend>/api`. Add an SPA rewrite of `/*` -> `/index.html`.
4. Set `CLIENT_URL` on the backend to the final frontend URL and redeploy.
