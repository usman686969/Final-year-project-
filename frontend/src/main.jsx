import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { SavedJobsProvider } from "./context/SavedJobsContext.jsx";
import { SocketProvider } from "./context/SocketContext.jsx";
import { UIProvider } from "./context/UIContext.jsx";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <UIProvider>
        <AuthProvider>
          <SocketProvider>
            <SavedJobsProvider>
              <App />
            </SavedJobsProvider>
          </SocketProvider>
        </AuthProvider>
      </UIProvider>
    </BrowserRouter>
  </React.StrictMode>
);
