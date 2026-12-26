import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { dashboardPathFor } from "../utils/roles.js";
import Loader from "./Loader.jsx";

const ProtectedRoute = ({ children, role }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Loader />;
  // Remember where the visitor was going so Login can send them back there.
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  // Wrong role: go to their own dashboard instead of the generic home page.
  if (role && ![].concat(role).includes(user.role)) return <Navigate to={dashboardPathFor(user.role)} replace />;

  return children;
};

export default ProtectedRoute;
