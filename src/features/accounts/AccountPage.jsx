/*
LOGIN AND SIGN-UP PAGE (inspectors only): one form serves both, plus
"Forgot password?". Data flow: form -> api() in src/lib/supabase.js ->
account-service.js -> Supabase. Styles: auth.css.
Clients don't have accounts any more: they book from an inspector's page.
*/
import React, { useState } from "react";
import { Check, CircleAlert, Eye, EyeOff } from "lucide-react";
import "./auth.css";
import { api, supabase, supabaseReady } from "../../lib/supabase.js";
import Brand from "./Brand.jsx";

const POINTS = [
  ["Your booking page", "One link to share. Clients book without an account."],
  [
    "Requests in one place",
    "Confirm the time and fee in two taps; clients get an email.",
  ],
  [
    "Inspect on your phone",
    "Photos and ratings room by room, even without signal.",
  ],
];

export default function AccountPage({ signup, authenticated, navigate }) {
  // CLIENT-OFF: signup used to ask "Client or Inspector?" (role state and the
  // role picker below). Every account is an inspector now.
  // const [role, setRole] = useState("client");
  const role = "inspector";
  const [show, setShow] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [password, setPassword] = useState(""),
    [notice, setNotice] = useState(""),
    [forgot, setForgot] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    const f = new FormData(e.currentTarget);
    setBusy(true);
    try {
      if (forgot) {
        if (!supabase) throw new Error("Accounts are not connected yet.");
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(
          String(f.get("email") || "").trim(),
          { redirectTo: location.origin + "/inspector/settings" },
        );
        if (resetError) throw resetError;
        setNotice(
          "If that email has an account, a reset link is on its way. Open it in this browser, then choose a new password under Account.",
        );
        return;
      }
      const r = await api(signup ? "signup" : "login", {
        name: f.get("name"),
        email: f.get("email"),
        password,
        role,
        company: f.get("company"),
      });
      if (r.confirmationRequired) {
        setNotice(
          "Check your inbox for a confirmation link and open it in this browser to finish. Already have an account? Log in.",
        );
        setPassword("");
      } else authenticated(r.user);
    } catch (err) {
      setError(
        /Invalid login credentials/i.test(err.message)
          ? "That email and password don't match. Try again or reset your password."
          : err.message,
      );
    } finally {
      setBusy(false);
    }
  }
  const switchTo = (to) => (e) => {
    e.preventDefault();
    navigate(to);
  };
  const title = forgot
    ? "Reset your password"
    : signup
      ? "Create your inspector account"
      : "Log in to NIDEL";
  return (
    <main className="ac">
      <aside className="ac-card" aria-label="What NIDEL does">
        <Brand />
        <h2>The booking page and field app for independent home inspectors.</h2>
        <ul>
          {POINTS.map(([head, text]) => (
            <li key={head}>
              <span className="ac-tick" aria-hidden="true">
                <Check size={16} strokeWidth={3} />
              </span>
              <span>
                <strong>{head}</strong>
                {text}
              </span>
            </li>
          ))}
        </ul>
      </aside>
      <section className="ac-main">
        <header className="ac-top">
          <Brand size={22} className="ac-mobile-brand" />
          <a href="/" className="n-link">
            Home
          </a>
        </header>
        <div className="ac-form-wrap">
          <h1>{title}</h1>
          {!forgot && (
            <p className="ac-sub">
              {signup ? "Already have an account? " : "New to NIDEL? "}
              <a
                className="n-link"
                href={signup ? "/login" : "/signup"}
                onClick={switchTo(signup ? "/login" : "/signup")}
              >
                {signup ? "Log in" : "Create an inspector account"}
              </a>
            </p>
          )}
          {/* CLIENT-OFF: the "I'm joining as a Client / Inspector" picker.
          <fieldset className="role-picker">…</fieldset> */}
          <form onSubmit={submit} className="ac-form">
            {!supabaseReady && (
              <p className="ac-setup" role="status">
                Accounts are not connected yet. Add the Supabase settings to
                sign up or log in.
              </p>
            )}
            {signup && !forgot && (
              <>
                <label className="n-field">
                  <span>Full name</span>
                  <input
                    name="name"
                    autoComplete="name"
                    minLength={2}
                    maxLength={100}
                    required
                    disabled={busy}
                  />
                </label>
                <label className="n-field">
                  <span>Company (optional)</span>
                  <input
                    name="company"
                    autoComplete="organization"
                    maxLength={120}
                    disabled={busy}
                  />
                </label>
              </>
            )}
            <label className="n-field">
              <span>Email</span>
              <input
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={254}
                required
                disabled={busy}
              />
            </label>
            {!forgot && (
              <label className="n-field">
                <span>Password</span>
                <span className="ac-password">
                  <input
                    name="password"
                    type={show ? "text" : "password"}
                    autoComplete={signup ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={signup ? 10 : undefined}
                    maxLength={128}
                    required
                    disabled={busy}
                    aria-describedby={signup ? "password-help" : undefined}
                  />
                  <button
                    type="button"
                    className="n-icon-btn"
                    aria-label={show ? "Hide password" : "Show password"}
                    aria-pressed={show}
                    onClick={() => setShow(!show)}
                  >
                    {show ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </span>
                {signup && (
                  <small id="password-help">At least 10 characters.</small>
                )}
              </label>
            )}
            {!signup && !forgot && (
              <button
                type="button"
                className="ac-forgot n-link"
                onClick={() => {
                  setForgot(true);
                  setError("");
                  setNotice("");
                }}
              >
                Forgot password?
              </button>
            )}
            {notice && (
              <p className="n-ok" role="status">
                <Check size={18} aria-hidden="true" /> {notice}
              </p>
            )}
            {error && (
              <p className="n-alert" role="alert">
                <CircleAlert size={18} aria-hidden="true" /> {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy || !supabaseReady}
              className={"n-btn is-block" + (busy ? " is-busy" : "")}
            >
              {busy
                ? "One moment…"
                : forgot
                  ? "Email me a reset link"
                  : signup
                    ? "Create account"
                    : "Log in"}
            </button>
            {forgot && (
              <button
                type="button"
                className="n-btn is-ghost"
                onClick={() => {
                  setForgot(false);
                  setNotice("");
                }}
              >
                Back to log in
              </button>
            )}
          </form>
          <p className="ac-client">
            Booking an inspection? You don't need an account: use the link your
            inspector sent you.
          </p>
        </div>
      </section>
    </main>
  );
}
