import React from "react";
import { Routes, Route } from "react-router-dom";

import Navbar from "./components/Navbar.jsx";
import Footer from "./components/Footer.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import AIAssistant from "./components/AIAssistant.jsx";
import RecruiterAssistant from "./components/RecruiterAssistant.jsx";
import { useAuth } from "./context/AuthContext.jsx";
import ScrollToTop from "./components/ScrollToTop.jsx";
import PageTitle from "./components/PageTitle.jsx";

import Home from "./pages/Home.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";
import ResetPassword from "./pages/ResetPassword.jsx";
import VerifyEmail from "./pages/VerifyEmail.jsx";
import Legal from "./pages/Legal.jsx";
import JobSearch from "./pages/JobSearch.jsx";
import JobDetails from "./pages/JobDetails.jsx";
import Companies from "./pages/Companies.jsx";
import CompanyDetails from "./pages/CompanyDetails.jsx";
import ResumeAnalyzer from "./pages/ResumeAnalyzer.jsx";
import JobSeekerDashboard from "./pages/JobSeekerDashboard.jsx";
import Profile from "./pages/Profile.jsx";
import MyApplications from "./pages/MyApplications.jsx";
import RecruiterDashboard from "./pages/RecruiterDashboard.jsx";
import PostJob from "./pages/PostJob.jsx";
import ManageJobs from "./pages/ManageJobs.jsx";
import ManageApplications from "./pages/ManageApplications.jsx";
import CompanyProfileForm from "./pages/CompanyProfileForm.jsx";
import AdminDashboard from "./pages/AdminDashboard.jsx";
import AdminCompanies from "./pages/AdminCompanies.jsx";
import AdminJobs from "./pages/AdminJobs.jsx";
import AdminUsers from "./pages/AdminUsers.jsx";
import Messages from "./pages/Messages.jsx";
import SavedJobs from "./pages/SavedJobs.jsx";
import RecruiterAnalytics from "./pages/RecruiterAnalytics.jsx";
import NotFound from "./pages/NotFound.jsx";

function App() {
  const { user } = useAuth();
  return (
    <>
      <ScrollToTop />
      <PageTitle />
      <Navbar />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />
          <Route path="/verify-email/:token" element={<VerifyEmail />} />
          <Route path="/privacy" element={<Legal page="privacy" key="privacy" />} />
          <Route path="/terms" element={<Legal page="terms" key="terms" />} />
          <Route path="/jobs" element={<JobSearch />} />
          <Route path="/jobs/:id" element={<JobDetails />} />
          <Route path="/companies" element={<Companies />} />
          <Route path="/companies/:id" element={<CompanyDetails />} />

          {/* Job Seeker */}
          <Route
            path="/resume-analyzer"
            element={
              <ProtectedRoute role="jobseeker">
                <ResumeAnalyzer />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute role="jobseeker">
                <JobSeekerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute role="jobseeker">
                <Profile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/messages"
            element={
              <ProtectedRoute role={["jobseeker", "recruiter"]}>
                <Messages />
              </ProtectedRoute>
            }
          />
          <Route
            path="/saved-jobs"
            element={
              <ProtectedRoute role="jobseeker">
                <SavedJobs />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-applications"
            element={
              <ProtectedRoute role="jobseeker">
                <MyApplications />
              </ProtectedRoute>
            }
          />

          {/* Recruiter */}
          <Route
            path="/recruiter/dashboard"
            element={
              <ProtectedRoute role="recruiter">
                <RecruiterDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/recruiter/company"
            element={
              <ProtectedRoute role="recruiter">
                <CompanyProfileForm />
              </ProtectedRoute>
            }
          />
          <Route
            path="/recruiter/jobs"
            element={
              <ProtectedRoute role="recruiter">
                <ManageJobs />
              </ProtectedRoute>
            }
          />
          <Route
            path="/recruiter/jobs/new"
            element={
              <ProtectedRoute role="recruiter">
                {/* Distinct keys: going from "Edit" to "Post a job" must give a
                    fresh, empty form instead of reusing the edit page's state. */}
                <PostJob key="new" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/recruiter/jobs/:id/edit"
            element={
              <ProtectedRoute role="recruiter">
                <PostJob key="edit" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/recruiter/analytics"
            element={
              <ProtectedRoute role="recruiter">
                <RecruiterAnalytics />
              </ProtectedRoute>
            }
          />
          <Route
            path="/recruiter/applications"
            element={
              <ProtectedRoute role="recruiter">
                <ManageApplications />
              </ProtectedRoute>
            }
          />

          {/* Admin */}
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute role="admin">
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/companies"
            element={
              <ProtectedRoute role="admin">
                <AdminCompanies />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/jobs"
            element={
              <ProtectedRoute role="admin">
                <AdminJobs />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute role="admin">
                <AdminUsers />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
      {user?.role === "recruiter" ? <RecruiterAssistant /> : <AIAssistant />}
    </>
  );
}

export default App;
