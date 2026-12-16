/*
INSTALLED-APP HELPERS shown on every page:
- "Offline" pill when there is no connection. It sits at the bottom left and
  never blocks a tap (the camera's buttons stay usable), and it hides on the
  camera and report screens, which show their own offline state.
- "Install NIDEL" suggestion on the login and signup pages only, when the
  browser offers it (dismissal is remembered on this device), plus a short
  hint for iPhone/iPad users.
*/
import React, { useEffect, useState } from "react";
import { Download, Share, WifiOff, X } from "lucide-react";
import { logError } from "../lib/logger.js";
import "./pwa.css";

const DISMISS_KEY = "nidel.installDismissed";
const remembered = () => {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
};
const fieldScreen = () =>
  /\/(capture|report)$/.test(location.pathname) ||
  location.pathname.startsWith("/dev/report");
const standalone = () =>
  matchMedia("(display-mode: standalone)").matches ||
  navigator.standalone === true;
// Safari on iPhone/iPad has no install prompt: people use Share > Add to Home Screen.
const iosSafari = () =>
  /iP(hone|ad|od)/.test(navigator.userAgent) &&
  /Safari/.test(navigator.userAgent) &&
  !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);

export default function PwaControls() {
  const [offline, setOffline] = useState(!navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [dismissed, setDismissed] = useState(remembered);
  const [path, setPath] = useState(location.pathname);

  useEffect(() => {
    const connection = () => setOffline(!navigator.onLine);
    const offerInstall = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const installed = () => setInstallPrompt(null);
    const moved = () => setPath(location.pathname);
    window.addEventListener("online", connection);
    window.addEventListener("offline", connection);
    window.addEventListener("beforeinstallprompt", offerInstall);
    window.addEventListener("appinstalled", installed);
    window.addEventListener("popstate", moved);
    // The router uses pushState without an event: check the address now and then.
    const timer = setInterval(moved, 1000);
    return () => {
      window.removeEventListener("online", connection);
      window.removeEventListener("offline", connection);
      window.removeEventListener("beforeinstallprompt", offerInstall);
      window.removeEventListener("appinstalled", installed);
      window.removeEventListener("popstate", moved);
      clearInterval(timer);
    };
  }, []);

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Not remembered in private mode.
    }
  };
  const install = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
    } catch (error) {
      logError(error, "opening app installation");
    } finally {
      setInstallPrompt(null);
    }
  };
  // The install suggestion shows only on the login and signup pages.
  const offerHere = path === "/login" || path === "/signup";
  const showIosHint =
    offerHere && !dismissed && !standalone() && iosSafari() && !installPrompt;

  return (
    <>
      {offline && !fieldScreen() && (
        <div className="pwa-connection" role="status">
          <WifiOff size={16} aria-hidden="true" />
          <span>Offline</span>
        </div>
      )}
      {!offline && offerHere && installPrompt && !dismissed && (
        <div className="pwa-install" aria-label="Install app">
          <button type="button" onClick={install}>
            <Download size={18} aria-hidden="true" />
            Install NIDEL on this device
          </button>
          <button
            type="button"
            aria-label="Don't suggest installing again"
            onClick={dismiss}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      )}
      {showIosHint && (
        <div className="pwa-install is-hint" role="note">
          <p>
            Install NIDEL: tap <Share size={16} aria-label="Share" /> then “Add
            to Home Screen”.
          </p>
          <button type="button" aria-label="Close" onClick={dismiss}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}
