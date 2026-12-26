# Aurelius AI — Project Guide for the Viva

This guide explains the whole project: what it does, how it is built, which technology is used where, and **why**. Each section ends with a short *"Asaan alfaaz mein"* summary in Roman Urdu, and section 14 lists likely viva questions with ready answers.

---

## 1. The project in one paragraph

**Aurelius AI** is an AI-powered job portal for the Pakistan job market, built with the **MERN stack** (MongoDB, Express.js, React, Node.js). It has three kinds of users: **job seekers**, **recruiters** and an **admin**. Job seekers upload a CV, and the system reads it, finds their skills, gives it a score out of 100 and recommends matching jobs. Recruiters post jobs and see their applicants **ranked by a "Hire Score"**. Both sides can chat in real time and schedule interviews, and an AI assistant understands plain English and **Roman Urdu** (for example *"mujhe Lahore mein React ki job chahiye"*).

> **Asaan alfaaz mein:** Ye ek job portal hai jo CV parh kar skills nikalta hai, CV ko score deta hai, aur jobs aur candidates ko AI ki madad se aapas mein match karta hai.

---

## 2. Technology stack — what, where, why

| Technology | Where it is used | Why we chose it |
|---|---|---|
| **React 18** | All screens (`frontend/src`) | Builds the UI from small reusable components; updates only the part of the page that changes. |
| **Vite** | Frontend dev server and build | Very fast start-up and hot reload; also proxies `/api` calls to the backend during development. |
| **React Router 6** | Page navigation (`App.jsx`) | Lets one page app have many "pages" (`/jobs`, `/dashboard`…) without reloading the browser. |
| **Axios** | All API calls (`src/api/axios.js`) | Simple HTTP client; an *interceptor* automatically attaches the login token to every request. |
| **react-icons** | Icons everywhere | One consistent icon set instead of emoji that look different on every phone. |
| **socket.io / socket.io-client** | Real-time chat and notifications | Keeps a live connection open so messages arrive instantly instead of refreshing. |
| **Node.js + Express 4** | Backend REST API (`backend/`) | JavaScript on the server too (one language for the whole project); Express makes routes and middleware simple. |
| **MongoDB + Mongoose 8** | Database (`backend/models`) | Flexible documents suit data like skill lists and CV analysis; Mongoose adds schemas and validation. |
| **JSON Web Token (jsonwebtoken)** | Login sessions | Stateless login: the server signs a token, the client sends it back; no session storage needed. |
| **bcryptjs** | Password storage | Passwords are stored only as salted hashes, never as plain text. |
| **multer** | File uploads (CV, avatars, logos) | Handles `multipart/form-data`, with file-type and size limits. |
| **pdf-parse** | Reading PDF CVs | Extracts the text from a PDF so we can analyse it. |
| **mammoth** | Reading DOCX CVs | A `.docx` is a zipped XML file; mammoth extracts its real text. |
| **nodemailer** | Emails (verification, reset, updates) | Sends email through Gmail SMTP; in development it falls back to a free Ethereal test inbox. |
| **google-auth-library** | "Continue with Google" | Verifies Google's ID token on the server so it can't be faked. |
| **helmet** | Security headers | Adds standard HTTP security headers in one line. |
| **express-rate-limit** | Login / reset / assistant endpoints | Stops brute-force password guessing and email spamming. |
| **cors** | Backend | Only allows our own frontend origin(s) to call the API from a browser. |
| **dotenv** | Configuration | Keeps secrets (DB password, JWT secret, SMTP password) in `.env`, out of the code. |

> **Asaan alfaaz mein:** Frontend React mein, backend Node/Express mein, data MongoDB mein. Baqi libraries khaas kaamon ke liye hain: login (JWT, bcrypt), file upload (multer), CV parhna (pdf-parse, mammoth), email (nodemailer), live chat (socket.io).

---

## 3. Architecture

```
 ┌───────────────────────┐   HTTPS / JSON (REST)    ┌──────────────────────────┐        ┌───────────┐
 │   React frontend      │ ───────────────────────▶ │  Express backend (API)   │ ─────▶ │  MongoDB  │
 │  (Vite, port 5173)    │ ◀─────────────────────── │  (Node.js, port 5000)    │ ◀───── │ (Atlas)   │
 │                       │                          │                          │        └───────────┘
 │  socket.io-client     │ ◀══ live WebSocket ═════▶│  socket.io server        │
 └───────────────────────┘                          │                          │──▶ Gmail SMTP (emails)
                                                    │  AI module (own code):   │──▶ Google (sign-in check)
                                                    │  resume analyzer,        │
                                                    │  matching, Hire Score,   │
                                                    │  assistants              │
                                                    └──────────────────────────┘
```

- It is a **client–server** design. The React app never touches the database; it only calls the API.
- The backend is split into layers: **routes** (URLs) → **middleware** (login check, file upload) → **controllers** (logic) → **models** (database).
- The "AI" runs **on our own server**. No CV is sent to an outside AI company, so it is free and private.

> **Asaan alfaaz mein:** Browser sirf API se baat karta hai, API database se. Live cheezon (chat, notifications) ke liye ek alag hamesha khula connection (WebSocket) hai.

---

## 4. Folder structure

```
aurelius-ai-job-portal/
├── backend/
│   ├── server.js              App start: security, CORS, rate limits, routes, socket.io
│   ├── config/db.js           MongoDB connection (+ one-time data migration)
│   ├── models/                10 database schemas (User, Job, Application, …)
│   ├── routes/                URL → controller mapping, with role guards
│   ├── controllers/           The business logic for each module
│   ├── middleware/            protect/authorize (JWT), file upload, error handler
│   ├── utils/
│   │   ├── resumeAnalyzer.js  AI module: text extraction, skills, score, matching
│   │   ├── experienceAnalyzer.js  Years, jobs, internships, projects, recency, level fit
│   │   ├── resumeStore.js     Saving/replacing CVs safely
│   │   ├── cleanup.js         Cascading deletes (job → bookmarks, interviews…)
│   │   ├── notify.js          In-app notification + email + job alerts
│   │   ├── realtime.js        socket.io rooms and pushes
│   │   ├── sendEmail.js       Nodemailer wrapper
│   │   ├── text.js            Regex escaping, input cleaning, job categories
│   │   └── seed.js            Demo data
│   └── uploads/               resumes/ (private), images/ (public)
└── frontend/src/
    ├── main.jsx, App.jsx      App start + all routes
    ├── api/axios.js           API client (adds token, handles expired login)
    ├── context/               Shared state: Auth, Socket, UI (toasts/confirm), SavedJobs
    ├── components/            Reusable pieces: Navbar, JobCard, Modal, ActionMenu, …
    ├── pages/                 One file per screen
    ├── hooks/                 Scroll animations (useReveal, useCountUp)
    └── utils/                 Formatting helpers (currency, dates, upload URLs)
```

---

## 5. Users and what each can do

| Job seeker | Recruiter | Admin |
|---|---|---|
| Register / sign in (email or Google) | Register / sign in | Created only by the seed script (no public sign-up) |
| Upload CV → score, skills, suggestions | Create a company profile (required before posting) | Platform statistics |
| Search & filter jobs, save jobs, job alerts | Post / edit / close / delete jobs | Activate / deactivate / delete users |
| AI-recommended jobs | See applicants ranked by Hire Score | Edit / delete companies |
| Apply with CV + cover letter (AI drafts) | Shortlist / accept / reject, private notes & ratings | Activate / deactivate / delete jobs |
| Confirm interview slots / ask to reschedule | Propose interview slots | |
| Chat after being shortlisted | Chat with shortlisted candidates | |
| Notifications (real time) | Hiring analytics, posting assistant | |

Roles are enforced **on the server**, not just hidden in the UI: every protected route uses `protect` (valid login) and `authorize("recruiter")`-style checks (right role). A job seeker calling a recruiter URL gets **403 Forbidden**.

---

## 6. Database design (MongoDB collections)

| Model | Important fields | Linked to |
|---|---|---|
| **User** | name, email (unique), password (hashed, hidden), role, skills, emailVerified, isActive | → Resume, → Company |
| **Company** | name, description, location, logo, benefits, teamMembers, techStack | → recruiter (User) |
| **Job** | title, description, location, skillsRequired[], jobType, experienceLevel, salaryMin/Max, isActive, views | → Company, → recruiter |
| **Resume** | fileName, filePath, extractedText, extractedSkills[], score, suggestions[] | → User |
| **Application** | status (Pending/Shortlisted/Accepted/Rejected), coverLetter, rating & recruiterNote (hidden), jobTitle/companyName copy | → Job, → seeker, → Resume |
| **Interview** | slots[1–3], selectedSlot, timeZone, mode, location, status | → Application, Job, recruiter, seeker |
| **Message** | text, read | → Application, → sender |
| **Notification** | type, title, message, link, read | → User |
| **SavedJob** | — | → User, → Job |
| **JobAlert** | keyword, location, jobType, enabled | → User |

Key design decisions:
- **Unique index `{job, seeker}`** on Application → the database itself blocks applying twice, even with a double-click.
- **`select: false`** on password, reset tokens, and the recruiter's private rating/note → they are never sent unless the code explicitly asks for them. A candidate can never see a recruiter's private note.
- Applications keep a **copy of jobTitle/companyName**, so a candidate's history still makes sense after a job is deleted.
- **Text index** on Job (title, description, skills) → fallback free-text search for the assistant.

> **Asaan alfaaz mein:** 10 collections hain. User aur Job markazi hain; Application in dono ko jorta hai. Sensitive fields (password, private notes) default mein chhupe rehte hain.

---

## 7. How a request flows (example: recruiter shortlists a candidate)

1. Recruiter clicks **Shortlist** → React calls `PUT /api/applications/:id/status` with `{ status: "Shortlisted" }`.
2. The Axios interceptor adds `Authorization: Bearer <token>`.
3. **`protect`** middleware verifies the JWT, loads the user and checks the account is active and verified.
4. **`authorize("recruiter")`** checks the role.
5. The **controller** loads the application and checks this recruiter owns the job (otherwise 403).
6. It saves the new status, then:
   - sends the candidate an **email** (names are HTML-escaped first),
   - creates a **notification** and pushes it live over **socket.io**,
   - unlocks **chat** for this application.
7. The response returns; the UI shows a green **toast** ("shortlisted — they've been notified").
8. Any error goes to the central **error handler**, which always returns `{ success: false, message }` with the correct status code.

---

## 8. Features — what, how, and why

### 8.1 Authentication
- **Register / login** — `authController.js`. Passwords are hashed with **bcrypt** (salted, 10 rounds) in a Mongoose `pre("save")` hook. Login returns a **JWT** valid for 7 days, stored in the browser and sent with every request.
- **Email verification** — after sign-up the user gets a link; until they click it, login returns `403 EMAIL_NOT_VERIFIED`. The link holds a random 32-byte token; **only its SHA-256 hash is stored**, it expires in 24 hours and works once.
  *Why:* stops fake accounts using someone else's email.
- **Forgot password** — same token technique, 30-minute expiry. The response is the same whether or not the email exists, so it can't be used to discover registered emails.
- **Google sign-in** — the frontend gets an ID token from Google; the **backend verifies it with Google** and only links accounts whose Google email is verified (prevents account takeover).
- **Session expiry** — if the server ever rejects the token, the Axios interceptor signs the user out of the UI automatically.

### 8.2 AI Resume Analyzer (`utils/resumeAnalyzer.js`)
1. **Extract text** — `pdf-parse` for PDF, `mammoth` for DOCX, best-effort text for old `.doc`.
2. **Detect skills** — the text is matched against a **taxonomy of 93 skills** (React, Node.js, SQL, C++, SEO, leadership…) using whole-word patterns, so "java" does not match inside "javascript", and symbol skills like `C++`/`C#` work.
3. **Score out of 100:**

   | Part | Points |
   |---|---|
   | Skill breadth: 4 per skill | up to 45 |
   | Length: 1 per 30 words | up to 20 |
   | Sections found (experience, education, project, skill, certification): 5 each | up to 25 |
   | Quantified achievements (e.g. "30%", "5+", "$100"): 2 each | up to 10 |

4. **Suggestions** — rule based: e.g. no "Experience" section → "Include a clearly labeled Experience section"; no numbers → "Quantify your achievements".

*Why rule-based and not ChatGPT?* It is **free, fast, works offline, gives the same result every time (explainable), and keeps CVs private** on our server. Because other code only calls `analyzeResume()`, an LLM could replace it later without changing anything else.

5. **Experience analysis** (`utils/experienceAnalyzer.js`) — reads the CV's work history:
   - finds **date ranges** like *"Jan 2021 – Present"*, *"03/2020 – 06/2022"* or *"2019-2022"* and adds up the **years of experience** (overlapping jobs counted once);
   - counts **jobs**, **internships** (lines containing "intern") and **projects** (entries in the Projects section);
   - finds **when they last worked** and whether a role is **current**;
   - ignores dates in the **Education** section (e.g. *"BS Computer Science 2019–2023"* is not work experience);
   - if the CV has no dates but says *"5+ years of experience"*, uses that as a fallback;
   - maps the result to a level: **Entry (under 3 yrs), Mid-Senior (3–7), Director/VP (8+)**. Internships count as half.

   The seeker sees *"Experience detected: ~2.5 yrs · 2 jobs · 1 internship · 4 projects · Currently working"* and gets suggestions such as *"Add start and end dates to every job"*.

### 8.3 Job recommendations
`matchJobs()` compares the seeker's skills (profile + CV) with each open job's `skillsRequired`.
**Match % = matched skills ÷ required skills × 100**, sorted best first. Shown on the dashboard and the home page, and on a job page as *"You have 3 of 5 skills"* with the matching skills highlighted.

### 8.4 Hire Score — ranking applicants (`applicationController.js`)
```
Hire Score = 50% × skill match + 20% × experience fit + 20% × resume score + 10% × cover-letter effort
```
- **Experience fit** compares the candidate's experience with the job's required level:

  - **Entry Level:** 100 if the candidate has any experience, an internship, or 2+ projects; 70 for a completely fresh profile; 75 ("above level") for over 6 years.
  - **Mid-Senior:** 3+ years = 100, 2–3 = 75, 1–2 = 50, under 1 = 25.
  - **Director/VP:** 8+ years = 100, 6–8 = 75, 4–6 = 50, under 4 = 25.

  If the last role ended **more than 2 years ago** (and nothing is current), 15 points are deducted. The recruiter sees a badge — *Meets level / Below level / Above level* — and the reason.
- Cover-letter effort: none = 0, short = 50, 80+ characters = 100.
- If a job lists no skills, the weights become experience 40%, resume 40%, cover letter 20%.
- Labels: **75+ Strong fit, 55+ Good fit, 35+ Possible fit, below Weak fit**.
- Recruiters also get the rank (*"#2 of 24"*), **AI top picks** (best 3 pending, shortlist in one click), a **side-by-side compare** of 2–3 candidates, plus private 1–5 star ratings and notes.

*Why a blend?* A perfect skill match with no relevant experience, a weak CV and no cover letter is a riskier hire than a slightly lower match with the right experience, a strong CV and a thoughtful letter. Including experience means a fresh graduate and a 6-year professional applying to a Mid-Senior job no longer get the same score.

### 8.5 AI Job Assistant for seekers (`assistantController.js`)
A chat widget that turns a sentence into a database search. It extracts:
- **Skills** (from the taxonomy), **category** (Engineering, Design, Data & AI…), **job type**, **experience level**, **remote**;
- **City**, including abbreviations (*lhr, bwp, isb*) and **misspellings** using **Levenshtein edit distance** (*"bahawapur" → Bahawalpur*);
- **Salary** in Pakistani style: *70k, 1 lakh, 50 hazar, "70000 se 100000 tak"*.

It **detects Roman Urdu** (by counting common Urdu words) and replies in the same language. It **remembers the previous search**, so typing just *"full-time"* refines the last query. If the combined filters find nothing, it retries with only the latest request and says so. Signed-in users can say *"match my CV"* to rank results by their own skills.

### 8.6 Recruiter posting assistant (`recruiterAssistantController.js`)
From one line (*"I need a Flutter developer, 3 years, Karachi"*) it fills the whole form: title, level (from "3 years"), skills, salary and a full job description.
- The **salary comes from real platform data**: the 25th–75th percentile of similar active jobs (needs at least 3); otherwise a default range for the level.
- Suggested skills are limited to the 93-skill taxonomy, so they can match CVs.
- *"Review my post"* scores the draft out of 100 (title, location, 3–10 skills, recognised skills, 300+ character description, salary shown).

### 8.7 AI cover-letter drafts
Three styles (Professional, Short, Enthusiastic). It **only claims skills the seeker actually has** on their profile/CV, and leaves `[bracketed]` blanks for things it can't know (a project, an achievement), so nothing false gets submitted by accident.

### 8.8 Applications and CV privacy
- Apply with the profile CV or attach a new one (which becomes the profile CV).
- **CVs are not public files.** Only the recruiter of that job can download the CV via `GET /api/applications/:id/resume`, which checks ownership.
- When a seeker uploads a new CV, the **old one is kept if any application uses it** (`resumeStore.js`), so recruiters always see the CV that was actually sent.

### 8.9 Interviews (`interviewController.js`)
Recruiter offers **1–3 time slots** (in the future, within 90 days) plus mode (Online / In-person / Phone) and link/address. The candidate **confirms one** or **asks to reschedule**. Times are stored in UTC and shown in **each person's own time zone**. Inviting a pending candidate auto-shortlists them; rejecting cancels open interviews.

### 8.10 Real-time chat and notifications (socket.io)
- Each signed-in tab opens one WebSocket, **authenticated with the same JWT**, and joins a private room `user:<id>`.
- The server pushes `notification:new` and `message:new` to that room → the bell and chat update instantly (measured ~135 ms).
- If WebSockets are blocked, slow polling still works as a fallback.
- **Spam-free chat rules:** chat opens **only after shortlisting**; at most **5 messages in a row** without a reply; after rejection the thread is **read-only**.

### 8.11 Job alerts and saved jobs
Seekers save jobs (bookmark) and create up to **5 alerts** (keyword / city / type). Alerts are **event-driven**: when a recruiter posts a job, matching alerts get a notification and an email immediately — no background scheduler is needed.

### 8.12 Recruiter analytics (`analyticsController.js`)
Hiring **funnel** (Applied → Shortlisted → Interviewing → Hired), **applications per day** for 14 days, **per-job table** with views and **conversion** (applicants ÷ views), average CV score, top skills among applicants, and upcoming interviews. Job views are counted when anyone except the job's own recruiter opens it.

### 8.13 Admin panel and safe deletes (`adminController.js`, `utils/cleanup.js`)
Admin sees platform stats and manages users, companies and jobs. Deleting is **cascading**:
- **Job deleted** → bookmarks removed, open interviews cancelled, applications kept (with the job title saved on them).
- **Company deleted** → all its jobs as above, logo file removed.
- **User deleted** → for a seeker: applications, CVs (files too), chats, alerts; for a recruiter: their company and jobs.
A deactivated user is disconnected from real-time immediately.

---

## 9. Security measures

| Threat | Protection | Where |
|---|---|---|
| Stolen database → passwords | bcrypt hashing; reset/verify tokens stored only as SHA-256 hashes | `models/User.js`, `authController.js` |
| Brute-force login / email spam | Rate limits: 50 per 15 min on auth, 5 on forgot-password & resend-verification | `server.js` |
| Using another user's data | Every action checks ownership (e.g. recruiter owns the job) and role | controllers, `authMiddleware.js` |
| NoSQL injection (`{"$gt": ""}`) | All inputs converted to plain strings before queries | `utils/text.js` → `str()` |
| Regex injection / ReDoS | User search text is regex-escaped | `utils/text.js` → `escapeRegex()` |
| HTML injection in emails | Names/titles HTML-escaped | `utils/notify.js` → `escapeHtml()` |
| Malicious links on company pages | Only `http(s)` URLs accepted | `companyController.js` → `cleanUrl()` |
| Private CVs | Not served publicly; owner-checked download | `server.js`, `applicationController.js` |
| Fake file uploads | Extension + MIME checks; 5 MB CV, 2 MB image; failed uploads deleted | `middleware/*Upload*`, `errorMiddleware.js` |
| Cross-site API calls | CORS allows only configured frontend origins | `server.js` |
| Leaking internals | Central error handler hides stack traces in production | `errorMiddleware.js` |
| Account takeover via Google | Only verified Google emails are linked | `authController.js` |
| Unverified accounts | Email verification required before login | `authController.js`, `authMiddleware.js` |

---

## 10. Frontend structure

- **`App.jsx`** — all routes. Private pages are wrapped in **`ProtectedRoute`**, which redirects to login (and back afterwards) or to the user's own dashboard if the role is wrong.
- **Contexts** (shared state, available to every component):
  - `AuthContext` — current user, login/register/logout.
  - `SocketContext` — the live connection + `useSocketEvent()` hook.
  - `UIContext` — `toast.success()` messages and the `confirm()` dialog (replaces the browser's grey alert boxes).
  - `SavedJobsContext` — which jobs are bookmarked, so every job card shows the right state.
- **Reusable components** — `JobCard`, `Modal`, `ActionMenu` (⋯ menu), `AvatarUpload`, `NotificationBell`, `AuthShell` (shared login/register layout), `PasswordInput`.
- **Responsive design** — checked on every page at 320, 355, 390 and 768 px wide; no sideways scrolling.

---

## 11. Main API endpoints

| Method | Endpoint | Who | Purpose |
|---|---|---|---|
| POST | `/api/auth/register`, `/login`, `/google` | Public | Sign up / sign in |
| POST | `/api/auth/verify-email/:token`, `/resend-verification` | Public | Email verification |
| POST / PUT | `/api/auth/forgot-password`, `/reset-password/:token` | Public | Password reset |
| GET / PUT | `/api/auth/me` | Signed in | Own profile |
| GET | `/api/jobs` (`?title=&location=&skills=&jobType=&category=&page=`) | Public | Search jobs |
| GET | `/api/jobs/recommendations` | Seeker | AI-matched jobs |
| POST / PUT / DELETE | `/api/jobs`, `/api/jobs/:id` | Recruiter | Manage own jobs |
| POST | `/api/resumes/upload` | Seeker | Upload + analyse CV |
| POST | `/api/applications` | Seeker | Apply |
| GET | `/api/applications/recruiter` | Recruiter | Applicants ranked by Hire Score |
| PUT | `/api/applications/:id/status`, `/review` | Recruiter | Decide / rate / note |
| GET | `/api/applications/:id/resume` | Recruiter (owner) | Download CV |
| POST / PUT | `/api/interviews`, `/:id/confirm`, `/:id/reschedule`, `/:id/cancel` | Both | Interview flow |
| GET / POST | `/api/messages/conversations`, `/api/messages/:applicationId` | Both | Chat |
| POST | `/api/assistant/query`, `/api/assistant/recruiter` | Public / Recruiter | AI assistants |
| GET | `/api/analytics/recruiter` | Recruiter | Hiring analytics |
| GET / PUT / DELETE | `/api/admin/*` | Admin | Moderation |

---

## 12. How to run

```bash
# Backend
cd backend
npm install
cp .env.example .env        # set MONGO_URI, JWT_SECRET (and SMTP_* for real email)
npm run seed                 # optional demo data
npm run dev                  # http://localhost:5000

# Frontend (second terminal)
cd frontend
npm install
cp .env.example .env
npm run dev                  # http://localhost:5173
```
Demo logins (password `password123`): `admin@demo.com`, `recruiter2@demo.com`, `ahmadali012@gmail.com` (seeker).

---

## 13. Suggested live demo order (5–7 minutes)

1. **Home → AI assistant:** type *"mujhe lahore mein react ki job chahiye 70k se 1 lakh"* → real results in Roman Urdu.
2. **Seeker:** upload a CV in Resume Analyzer → score, skills, suggestions → open a job → *"You have 3 of 5 skills"* → apply with **Suggest with AI** cover letter.
3. **Recruiter (second browser window):** Applications → ranked by **Hire Score**, open the score breakdown → **Shortlist** → toast + candidate's bell updates instantly.
4. **Chat:** send a message → it appears instantly in the other window.
5. **Interview:** propose 2 slots → candidate confirms one.
6. **Posting assistant:** *"I need a Flutter developer, 3 years, Karachi"* → Apply to form.
7. **Analytics** page → funnel and conversion.

---

## 14. Likely viva questions — with answers

**Q1. Why the MERN stack?**
One language (JavaScript) for frontend and backend, a large ecosystem, and MongoDB's flexible documents suit data like skill lists and CV analysis results.

**Q2. Where is the "AI" in your project?**
In four places: the resume analyzer (text extraction, skill detection, scoring, suggestions), job recommendations (skill matching), the Hire Score that ranks applicants, and the two natural-language assistants (seeker search and recruiter posting). It is rule-based NLP and scoring that we wrote ourselves, not an external LLM.

**Q3. Why not use ChatGPT / an LLM?**
Cost, privacy (CVs never leave our server), speed, and consistency — the same CV always gets the same score, so results can be explained. The analyzer has one function interface, so an LLM could be swapped in later without changing the rest of the system.

**Q4. How is the resume score calculated?**
Skills (4 points each, up to 45) + length (up to 20) + key sections found (5 each, up to 25) + quantified achievements (up to 10) = 100.

**Q5. How does the Hire Score work?**
50% skill match + 20% experience fit + 20% resume score + 10% cover-letter effort. Skill match = matched required skills ÷ total required skills. Experience fit compares the years, internships, projects and recency found on the CV with the job's level (Entry / Mid-Senior / Director).

**Q5b. How do you know a candidate's experience from a CV?**
The experience analyzer finds date ranges (e.g. "Jan 2021 – Present"), adds up the months while merging overlapping jobs, ignores dates in the Education section, counts internships and projects, and checks how recently the person worked. It is an estimate because CVs have no fixed format, so the UI marks it with "~" and shows the reason to the recruiter.

**Q6. How does authentication work?**
On login the server checks the bcrypt hash and returns a signed JWT. The frontend sends it in the `Authorization` header; the `protect` middleware verifies the signature and expiry on every protected request, and `authorize` checks the role.

**Q7. Why JWT instead of sessions?**
JWT is stateless: the server doesn't store sessions, so it scales easily and works the same for the REST API and the socket connection.

**Q8. How do you store passwords?**
Never in plain text — bcrypt with a salt. Even we cannot read them.

**Q9. How does email verification stay secure?**
A random 32-byte token is emailed; only its SHA-256 hash is saved, it expires in 24 hours and can be used once. Login is blocked until it's verified.

**Q10. How does real-time chat work?**
socket.io keeps a WebSocket open. The connection is authenticated with the JWT, and each user joins a private room. When a message is saved, the server emits it to the recipient's room, and the React component listening for `message:new` adds it immediately.

**Q11. How do you stop spam in chat?**
Chat opens only after the recruiter shortlists the application; one side can send at most 5 messages without a reply; rejected applications become read-only.

**Q12. How does the assistant understand Roman Urdu and misspellings?**
Pattern matching for skills, job types, levels and salary words (k, lakh, hazar), a list of city abbreviations, Levenshtein edit distance for misspelled cities, and a count of common Urdu words to decide which language to reply in.

**Q13. How do you prevent someone seeing another person's CV?**
CV files are not in a public folder. The only way to download one is an API call that checks the requester is the recruiter who owns the job that application was made to.

**Q14. What happens if a job is deleted?**
A cascade: bookmarks are removed and open interviews cancelled, but the candidates' applications remain with the job title saved on them, so their history isn't lost.

**Q15. How do you prevent duplicate applications?**
A unique database index on `{job, seeker}`, a check before inserting, and a click-guard on the button. Even two simultaneous requests can't create two applications.

**Q16. What is middleware?**
A function that runs before the route's controller. We use it for security headers, CORS, rate limits, JSON parsing, the login check (`protect`), the role check (`authorize`), file uploads (`multer`) and the central error handler.

**Q17. What is CORS and why do you need it?**
A browser rule that blocks a website from calling an API on another origin unless the API allows it. Our API only allows our own frontend's origin.

**Q18. What is React Context and why did you use it?**
A way to share data (logged-in user, socket, toasts, saved jobs) with every component without passing props through every level.

**Q19. How is the site responsive?**
CSS Grid and Flexbox with media queries at 960, 640 and 420 px. Grids collapse to one column, the dashboard menu becomes a grid of chips, and forms stack. It was tested at 320, 355, 390 and 768 px with no horizontal scrolling.

**Q20. What would you improve next?**
See section 15.

---

## 15. Limitations and future work (be honest in the viva)

- **Rule-based AI:** skill detection only knows the 93 skills in the taxonomy; an ML/LLM model could understand synonyms and context.
- **Experience is estimated** from dates and section headings; unusual CV layouts (dates in tables, no dates at all) can be misread.
- **Old `.doc` files** are parsed only roughly (PDF and DOCX are fully supported).
- **No automated tests** yet — testing was manual plus scripted end-to-end checks.
- **File storage is local** (`uploads/`); production should use cloud storage (e.g. S3 / Cloudinary).
- **JWT stays valid for 7 days** even after a password change; a token-version check would revoke old sessions.
- **Future features:** a "No-Ghosting" company response score, fair-pay check for job salaries, an Urdu voice CV builder, and a mobile app.
