import React from "react";
import { Link } from "react-router-dom";

// Plain-language Privacy policy and Terms of use, describing what this
// platform actually does with data. Rendered by /privacy and /terms.
const CONTENT = {
  privacy: {
    title: "Privacy policy",
    intro:
      "This page explains what information Aurelius AI collects, why, and who can see it. Aurelius AI is a final year academic project; it is not operated as a commercial service.",
    sections: [
      {
        heading: "What we collect",
        items: [
          "Account details: your name, email address, chosen role (job seeker or recruiter) and, if you add them, your phone number, skills and profile photo.",
          "Your CV / resume file and the text and skills our analyzer extracts from it, together with its score and suggestions.",
          "Job applications, cover letters, interview times, and chat messages you send through the platform.",
          "For recruiters: your company profile and the jobs you post. Page views on a job are counted as a simple number, without identifying the viewer.",
        ],
      },
      {
        heading: "Who can see it",
        items: [
          "Your CV is never public. Only the recruiter of a job you apply to can open the CV you sent with that application.",
          "Recruiters see your name, email, phone (if added), skills and cover letter for applications made to their own jobs.",
          "Recruiters' private ratings and notes on an application are never shown to the candidate.",
          "Company profiles and open jobs are public. Platform administrators can view and moderate accounts, companies and jobs.",
        ],
      },
      {
        heading: "How it is used",
        items: [
          "To match you with jobs and rank applicants (the AI Resume Analyzer and Hire Score run on our own server — your CV is not sent to any outside AI service).",
          "To send account emails: email verification, password reset, application updates, interview invitations and the job alerts you set up.",
          "Passwords are stored only as secure hashes and are never visible to anyone.",
        ],
      },
      {
        heading: "Your choices",
        items: [
          "You can edit your profile and skills, replace your CV, pause or delete job alerts, and remove saved jobs at any time.",
          "To have your account and its data deleted, contact a platform administrator.",
        ],
      },
    ],
  },
  terms: {
    title: "Terms of use",
    intro:
      "By creating an account or using Aurelius AI you agree to these simple rules. They exist to keep the platform useful and fair for both job seekers and recruiters.",
    sections: [
      {
        heading: "Accounts",
        items: [
          "Use your real name and an email address you own — new accounts must verify their email before signing in.",
          "Keep your password private. You are responsible for activity on your account.",
          "One account per person. Administrator accounts are not available through public sign-up.",
        ],
      },
      {
        heading: "Job seekers",
        items: [
          "Only upload a CV and information that are truthful and your own.",
          "AI scores and match percentages are guidance, not a guarantee of being shortlisted or hired.",
        ],
      },
      {
        heading: "Recruiters",
        items: [
          "Post only real vacancies, with accurate titles, locations and salary ranges.",
          "Use candidate information only to assess applications to your own jobs, and do not share it outside your hiring process.",
          "Chat with candidates opens after you shortlist them; keep messages professional and relevant to the role.",
        ],
      },
      {
        heading: "Not allowed",
        items: [
          "Fake jobs, spam, harassment, or asking candidates for payment.",
          "Attempting to access other users' data or to disrupt the platform.",
        ],
      },
      {
        heading: "Moderation",
        items: [
          "Administrators may deactivate accounts or remove jobs and companies that break these terms.",
          "The platform is provided as an academic project, as-is and without any warranty.",
        ],
      },
    ],
  },
};

const Legal = ({ page }) => {
  const c = CONTENT[page];
  return (
    <div className="page">
      <div className="container legal">
        <div className="section-label">Aurelius AI</div>
        <h1>{c.title}</h1>
        <p className="legal-intro">{c.intro}</p>

        {c.sections.map((s) => (
          <section key={s.heading} className="card legal-section">
            <h3>{s.heading}</h3>
            <ul>
              {s.items.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </section>
        ))}

        <p className="muted legal-foot">
          See also: {page === "privacy" ? <Link to="/terms">Terms of use</Link> : <Link to="/privacy">Privacy policy</Link>}
        </p>
      </div>
    </div>
  );
};

export default Legal;
