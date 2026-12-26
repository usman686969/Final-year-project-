import React from "react";
import { Link } from "react-router-dom";

const NotFound = () => (
  <div className="page container empty-state">
    <h1 style={{ fontSize: "3.5rem" }}>404</h1>
    <h3>This page doesn't exist</h3>
    <p>The page you're looking for may have been moved or removed.</p>
    <Link to="/" className="btn btn-primary mt-16">Back to home</Link>
  </div>
);

export default NotFound;
