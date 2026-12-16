/*
START HERE: index.html loads this file to start the platform.
Global styles load first: the fonts (styles/fonts.css, self-hosted so they
also work offline in the installed app), global.css and the NIDEL design
system (styles/nidel.css, which also holds the Blueprint and Brick themes).
Each feature also keeps its own styles beside its UI.
AppRouter chooses the current page, and HomePage is the public landing page.
ErrorBoundary shows a Reload message if a page crashes unexpectedly.
*/
import React from "react";
import { createRoot } from "react-dom/client";
import "./styles/fonts.css";
import "./styles/global.css";
import "./styles/nidel.css";
import { AppRouter } from "./app/AppRouter.jsx";
import ErrorBoundary from "./app/ErrorBoundary.jsx";
import HomePage from "./features/home/HomePage.jsx";
import PwaControls from "./app/PwaControls.jsx";

// Only navigation failures get a connection screen. No app or API data is cached.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.warn("App installation support could not start.", error);
    });
  });
}

createRoot(document.getElementById("root")).render(
  <ErrorBoundary>
    <PwaControls />
    <AppRouter Home={HomePage} />
  </ErrorBoundary>,
);
