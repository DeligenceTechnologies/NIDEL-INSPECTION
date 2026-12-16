/*
INSPECTOR WORKSPACE: the five places an inspector goes, inside the app frame
(InspectorShell.jsx):
- Home (/dashboard/inspector): today's next inspection, new requests, the
  booking page link and anything that needs attention.
- Requests (/inspector/requests): every request and appointment, by status.
- Calendar (/inspector/calendar): appointments by day, working hours, time off.
- Booking page (/inspector/booking-page): the shareable profile link, photo,
  publish switch, profile sections and reviews.
- Account (/inspector/settings): availability, working week, time off, email
  alerts and password. Plus Reviews (/inspector/reviews).
Profile data is saved with a version check so two tabs can't overwrite each
other. The /dev/inspector-... addresses show the same screens with sample data.
*/
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Link2,
  Navigation,
  Pencil,
  Phone,
  Play,
  Plus,
  Share2,
  Star,
  X,
} from "lucide-react";
import ListingSettings from "../bookings/components/ListingSettings.jsx";
import EmailAlertSettings from "../notifications/EmailAlertSettings.jsx";
import { previewAlertService } from "../notifications/alert-groups.js";
import {
  inspectorService,
  profileError,
} from "../inspector-profile/inspector-service.js";
import {
  blankProfile,
  hydrateProfile,
  completion,
  validateStep,
  DAYS,
  STEPS,
  zonesFor,
  zoneLabel,
} from "../inspector-profile/inspector-model.js";
import { supabase } from "../../lib/supabase.js";
import { service as bookingService } from "../bookings/services/api.js";
import { bookingError } from "../bookings/services/booking-service.js";
import {
  badgeFor,
  INBOX_FILTERS,
  inFilter,
  money,
  serviceSummary,
} from "../bookings/model/booking-model.js";
import ProgressSteps from "../bookings/components/ProgressSteps.jsx";
import InspectorReviews, {
  waitingForReply,
} from "../reviews/InspectorReviews.jsx";
import {
  previewReviewService,
  sampleReviews,
} from "../reviews/review-service.js";
import { averageText, summarize } from "../reviews/review-model.js";
import { quietly } from "../../lib/logger.js";
import InspectorShell, { inspectorPath } from "./InspectorShell.jsx";
import { previewBookingService } from "./preview-data.js";
import {
  appointmentsByDay,
  availabilityOn,
  bookingLink,
  calendarDays,
  credentialReminders,
  dateKey,
  greeting,
  mapsLink,
  nextInspection,
  telLink,
  whenLabel,
} from "./workspace-model.js";
import "./inspector-workspace.css";

// Development previews: email choices, reviews and requests kept in memory.
const previewAlerts = previewAlertService();
const previewReviews = previewReviewService({ seed: sampleReviews("preview") });
const previewRequests = previewBookingService();

export const requestPath = (id, preview = false) =>
  preview ? "/dev/inspector-request?id=" + id : "/inspector/inspections/" + id;

function Badge({ r, userId }) {
  const b = badgeFor(r, userId);
  return <span className={"n-badge is-" + b.key}>{b.label}</span>;
}

// One request in a list: status, when, where, who, fee, and its progress.
export function RequestCard({ r, userId, href, go }) {
  return (
    <a
      className="iw-req"
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        go(href);
      }}
    >
      <span className="iw-req-top">
        <Badge r={r} userId={userId} />
        <span className={"iw-req-fee" + (r.price == null ? " is-todo" : "")}>
          {r.price != null ? money(r.price, r.currency) : "Fee to set"}
          <ChevronRight size={18} aria-hidden="true" />
        </span>
      </span>
      <strong className="iw-req-address">{r.details.address}</strong>
      <span className="iw-req-meta">
        <b>{whenLabel(r.starts_at, r.timezone)}</b> · {r.client_name} ·{" "}
        {r.details.city}
      </span>
      <ProgressSteps request={r} compact />
    </a>
  );
}

// Share the booking page: the phone's share sheet, or copy the link.
async function shareLink(link, name) {
  if (navigator.share) {
    try {
      await navigator.share({
        title: `${name} · Book an inspection`,
        text: `Book a home inspection with ${name}.`,
        url: link,
      });
      return "";
    } catch (e) {
      if (e?.name === "AbortError") return "";
    }
  }
  try {
    await navigator.clipboard.writeText(link);
    return "Link copied. Paste it in a text, an email or on your website.";
  } catch {
    return "Copy this link: " + link;
  }
}

function PasswordForm({ preview }) {
  const [open, setOpen] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    const f = new FormData(e.currentTarget);
    if (f.get("password") !== f.get("confirm")) {
      setError("The two passwords are different.");
      return;
    }
    if (preview) {
      setMessage("Preview only. No password was changed.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: f.get("password"),
      });
      if (error) throw error;
      setOpen(false);
      setMessage("Your password is updated.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="n-card is-pad iw-block">
      <h2>Password</h2>
      {!open ? (
        <button
          className="n-btn is-secondary"
          onClick={() => {
            setOpen(true);
            setMessage("");
          }}
        >
          Change password
        </button>
      ) : (
        <form onSubmit={submit} className="iw-form">
          <fieldset disabled={busy}>
            <label className="n-field">
              <span>New password</span>
              <input
                autoFocus
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={10}
                maxLength={128}
              />
              <small>At least 10 characters.</small>
            </label>
            <label className="n-field">
              <span>Type it again</span>
              <input
                name="confirm"
                type="password"
                autoComplete="new-password"
                required
                minLength={10}
                maxLength={128}
              />
            </label>
            <div className="iw-row">
              <button className="n-btn">
                {busy ? "Updating…" : "Update password"}
              </button>
              <button
                type="button"
                className="n-btn is-ghost"
                onClick={() => {
                  setOpen(false);
                  setError("");
                }}
              >
                Cancel
              </button>
            </div>
          </fieldset>
        </form>
      )}
      {error && (
        <p role="alert" className="n-alert">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="n-ok">
          {message}
        </p>
      )}
    </section>
  );
}

// Month calendar with appointments (dots) and working days (shading).
function MonthCalendar({ data, today, byDay, selected, onSelect }) {
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [year, m] = month.split("-").map(Number);
  function move(delta) {
    const d = new Date(Date.UTC(year, m - 1 + delta, 1));
    setMonth(d.toISOString().slice(0, 7));
  }
  return (
    <section className="n-card iw-month" aria-label="Calendar">
      <header>
        <h2>
          {new Intl.DateTimeFormat("en-US", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          }).format(new Date(Date.UTC(year, m - 1, 1)))}
        </h2>
        <div>
          <button
            className="n-icon-btn"
            aria-label="Previous month"
            onClick={() => move(-1)}
          >
            <ChevronLeft size={20} />
          </button>
          <button
            className="n-btn is-ghost is-small"
            onClick={() => {
              setMonth(today.slice(0, 7));
              onSelect(today);
            }}
          >
            Today
          </button>
          <button
            className="n-icon-btn"
            aria-label="Next month"
            onClick={() => move(1)}
          >
            <ChevronRight size={20} />
          </button>
        </div>
      </header>
      <div className="iw-week" aria-hidden="true">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((x) => (
          <span key={x}>{x}</span>
        ))}
      </div>
      <div className="iw-days">
        {calendarDays(year, m - 1).map((day) => {
          const state = availabilityOn(data, day.key);
          const jobs = byDay[day.key] || [];
          return (
            <button
              key={day.key}
              aria-label={`${day.key}: ${jobs.length ? jobs.length + " inspection" + (jobs.length > 1 ? "s" : "") + ", " : ""}${state.label}${day.key === today ? ", today" : ""}`}
              aria-pressed={selected === day.key}
              className={[
                day.current ? "" : "is-outside",
                "is-" + state.kind,
                day.key === today ? "is-today" : "",
              ].join(" ")}
              onClick={() => onSelect(day.key)}
            >
              <span>{day.number}</span>
              {jobs.length > 0 && (
                <i className="iw-dots" aria-hidden="true">
                  {jobs.slice(0, 3).map((r) => (
                    <b key={r.id} className={"is-" + r.status} />
                  ))}
                </i>
              )}
            </button>
          );
        })}
      </div>
      <p className="iw-legend">
        <span>
          <i className="is-confirmed" /> Booked
        </span>
        <span>
          <i className="is-requested" /> Requested
        </span>
        <span>
          <i className="is-working-key" /> Working day
        </span>
      </p>
    </section>
  );
}

export default function InspectorWorkspace({
  user,
  navigate,
  logout,
  view = "home",
  gate = false,
  preview = false,
}) {
  const [row, setRow] = useState(null),
    [data, setData] = useState(() => blankProfile(user)),
    [loading, setLoading] = useState(true),
    [loadFailed, setLoadFailed] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false),
    [away, setAway] = useState({ from: "", to: "", reason: "" }),
    [requests, setRequests] = useState(null),
    [requestError, setRequestError] = useState(""),
    [filter, setFilter] = useState("active"),
    [day, setDay] = useState(""),
    [reviewList, setReviewList] = useState([]),
    [shared, setShared] = useState(""),
    [published, setPublished] = useState(null);
  const saving = useRef(false);
  const api = preview ? previewRequests : bookingService;
  const reviewApi = preview ? previewReviews : bookingService;
  const edit = (step = 0) =>
    navigate(
      `${preview ? "/dev/inspector-" : "/inspector/"}profile?step=${step}`,
    );
  const name = data.name || user.name || "Inspector";
  const first = name.split(" ")[0];

  async function load() {
    setLoading(true);
    setError("");
    try {
      let saved;
      if (preview) {
        const draft = blankProfile(user);
        Object.assign(draft, {
          name: user.name,
          company: "Morgan Home Inspections",
          city: "Toronto",
          province: "Ontario",
          country: "CA",
          phone: "416 555 0100",
          services: ["Pre-purchase home inspection", "Radon measurement"],
          propertyTypes: ["Detached home", "Townhouse", "Condominium"],
          serviceAreas: ["Toronto", "Mississauga", "Oakville", "Burlington"],
        });
        for (const d of DAYS.slice(0, 5)) draft.schedule[d].enabled = true;
        saved = { data: draft, status: "complete", version: 0 };
      } else saved = await inspectorService.load(user.id);
      if (gate) {
        navigate(
          saved?.status === "complete"
            ? inspectorPath("home")
            : "/inspector/profile",
          true,
        );
        return;
      }
      setRow(saved);
      setLoadFailed(false);
      setData(hydrateProfile(saved?.data, user));
      setDirty(false);
    } catch (e) {
      setError(profileError(e));
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }
  async function loadRequests() {
    setRequestError("");
    try {
      setRequests(await api.list());
    } catch (e) {
      setRequestError(bookingError(e));
      setRequests((r) => r || []);
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the inspector or entry mode changes
  }, [user.id, gate]);
  useEffect(() => {
    if (gate) return;
    loadRequests();
    // Check for new requests every minute while the tab is visible.
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") loadRequests();
    }, 60000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one list per account
  }, [user.id, gate, preview]);
  // Is the booking page live? (inspector_listings.published)
  useEffect(() => {
    if (gate) return;
    let live = true;
    api
      .listing(user.id)
      .then((l) => live && setPublished(!!l?.published))
      .catch(quietly("checking the booking page"));
    return () => {
      live = false;
    };
  }, [api, user.id, gate]);
  async function setLive(visible) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setPublished(await api.publish(visible));
      setNotice(
        visible
          ? "Your booking page is live. Anyone with the link can book you."
          : 'Your booking page is hidden. The link shows "not available".',
      );
    } catch (e) {
      setError(bookingError(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    let live = true;
    reviewApi
      .inspectorReviews()
      .then((list) => live && setReviewList(list || []))
      .catch(quietly("loading reviews"));
    return () => {
      live = false;
    };
  }, [reviewApi]);
  useEffect(() => {
    function warn(e) {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    const titles = {
      home: "Home",
      requests: "Requests",
      calendar: "Calendar",
      profile: "Booking page",
      account: "Account",
      reviews: "Reviews",
    };
    document.title = (titles[view] || "Workspace") + " | NIDEL Inspect";
  }, [view]);

  async function signOut() {
    if (dirty && !window.confirm("Discard unsaved changes and log out?"))
      return;
    try {
      await logout();
    } catch (e) {
      setError(e.message);
    }
  }
  function go(to) {
    if (saving.current) return;
    if (dirty && !window.confirm("Discard your unsaved changes?")) return;
    if (dirty) setData(hydrateProfile(row?.data, user));
    setDirty(false);
    setError("");
    setNotice("");
    navigate(to);
  }
  function update(key, value) {
    setData((d) => ({ ...d, [key]: value }));
    setDirty(true);
    setNotice("");
  }
  async function persist(next = data, message = "Saved.") {
    if (saving.current) return;
    const errors = validateStep(next, 3);
    if (errors.length) {
      setError(errors.join(" "));
      return;
    }
    saving.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (preview) {
        setData(next);
        setRow((previous) => ({ ...previous, data: next }));
        setDirty(false);
        setNotice("Preview only: " + message);
        return;
      }
      const saved = await inspectorService.save(
        user.id,
        next,
        row?.version || 0,
        row?.status === "complete",
      );
      setRow(saved);
      setData(hydrateProfile(saved.data, user));
      setDirty(false);
      setNotice(message);
    } catch (e) {
      setError(profileError(e));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  const link = bookingLink(user.id);
  async function share() {
    setShared(await shareLink(link, name));
  }

  const today = dateKey(new Date(), data.timezone),
    reminders = credentialReminders(data, today),
    pct = completion(data),
    list = useMemo(() => requests || [], [requests]),
    fresh = list.filter((r) => r.status === "requested"),
    next = nextInspection(list),
    byDay = useMemo(
      () => appointmentsByDay(list, data.timezone),
      [list, data.timezone],
    ),
    waiting = waitingForReply(reviewList),
    reviewSummary = summarize(reviewList);
  const open = (r) => go(requestPath(r.id, preview));
  const accepting = data.availability === "accepting";

  if (loading)
    return (
      <div className="auth-loading" role="status">
        <span className="n-skeleton" style={{ width: 220, height: 18 }} />
        <p>Opening your workspace…</p>
      </div>
    );
  if (loadFailed)
    return (
      <div className="auth-loading">
        <h1>We couldn’t load your profile.</h1>
        <p role="alert">{error}</p>
        <div className="iw-row">
          <button className="n-btn" onClick={load}>
            Try again
          </button>
          <button
            className="n-btn is-secondary"
            onClick={() => navigate("/inspector/profile")}
          >
            Open profile setup
          </button>
        </div>
      </div>
    );

  const messages = (
    <>
      {published === false && row?.status === "complete" && (
        <div role="alert" className="n-alert iw-message iw-hidden-page">
          <span>
            Your booking page is hidden. Anyone who opens your link sees "This
            booking page isn't available".
          </span>
          <button
            className="n-btn is-small"
            disabled={busy}
            onClick={() => setLive(true)}
          >
            {busy ? "Saving…" : "Make it live"}
          </button>
        </div>
      )}
      {error && (
        <div role="alert" className="n-alert iw-message">
          <span>{error}</span>
          {dirty && (
            <button
              className="n-btn is-ghost is-small"
              onClick={() => {
                if (window.confirm("Reload and discard unsaved changes?"))
                  load();
              }}
            >
              Reload saved profile
            </button>
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="n-ok iw-message">
          <Check size={18} aria-hidden="true" /> {notice}
        </p>
      )}
      {shared && (
        <p role="status" className="n-ok iw-message">
          <Check size={18} aria-hidden="true" /> {shared}
          <button
            className="n-icon-btn"
            aria-label="Close"
            onClick={() => setShared("")}
          >
            <X size={18} />
          </button>
        </p>
      )}
    </>
  );

  const availabilityButton = (
    <button
      className={"iw-availability" + (accepting ? "" : " is-paused")}
      aria-pressed={accepting}
      disabled={busy}
      onClick={() =>
        persist(
          { ...data, availability: accepting ? "paused" : "accepting" },
          accepting
            ? "New requests are paused. Existing inspections stay as they are."
            : "You're taking requests again.",
        )
      }
    >
      <i aria-hidden="true" />
      {busy ? "Saving…" : accepting ? "Taking requests" : "Requests paused"}
    </button>
  );

  let body;
  if (view === "home") {
    body = (
      <>
        <header className="n-page-head">
          <div>
            <h1>
              {greeting(Date.now(), data.timezone)}, {first}
            </h1>
            <p>
              {new Intl.DateTimeFormat("en-US", {
                dateStyle: "full",
                timeZone: data.timezone,
              }).format(new Date())}
            </p>
          </div>
          {availabilityButton}
        </header>
        {messages}
        <div className="iw-home">
          <div className="iw-col">
            <section className="iw-next" aria-labelledby="next-title">
              {next ? (
                <>
                  <header>
                    <h2 id="next-title" className="n-label">
                      Next inspection
                    </h2>
                    <strong className="iw-next-when">
                      {whenLabel(next.starts_at, next.timezone)}
                    </strong>
                  </header>
                  <div className="iw-next-body">
                    <h3>{next.details.address}</h3>
                    <p>
                      {next.details.city} · {next.client_name} ·{" "}
                      {serviceSummary(next.details)}
                    </p>
                    <div className="iw-next-actions">
                      <a
                        className="n-btn"
                        href={requestPath(next.id, preview)}
                        onClick={(e) => {
                          e.preventDefault();
                          open(next);
                        }}
                      >
                        <Play size={18} aria-hidden="true" />
                        {next.status === "in_progress"
                          ? "Continue inspection"
                          : "Open & start"}
                      </a>
                      {next.details.phone && (
                        <a
                          className="n-btn is-secondary"
                          href={telLink(next.details.phone)}
                        >
                          <Phone size={18} aria-hidden="true" /> Call
                        </a>
                      )}
                      <a
                        className="n-btn is-secondary"
                        href={mapsLink(next.details)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Navigation size={18} aria-hidden="true" /> Directions
                      </a>
                    </div>
                  </div>
                </>
              ) : (
                <div className="iw-next-empty">
                  <h2 id="next-title">No inspections booked yet</h2>
                  <p>
                    Share your booking page. When someone books, the request
                    shows up here and you get an email.
                  </p>
                  <button className="n-btn" onClick={share}>
                    <Share2 size={18} aria-hidden="true" /> Share booking page
                  </button>
                </div>
              )}
            </section>

            <section className="n-section" aria-labelledby="new-title">
              <div className="n-section-head">
                <h2 id="new-title">
                  New requests
                  {fresh.length > 0 && (
                    <span className="iw-count">{fresh.length}</span>
                  )}
                </h2>
                <a
                  className="n-link"
                  href={inspectorPath("requests", preview)}
                  onClick={(e) => {
                    e.preventDefault();
                    setFilter("new");
                    go(inspectorPath("requests", preview));
                  }}
                >
                  All requests
                </a>
              </div>
              {requests === null ? (
                <span className="n-skeleton" />
              ) : requestError ? (
                <p className="n-alert">{requestError}</p>
              ) : fresh.length ? (
                <div className="iw-reqs">
                  {fresh.slice(0, 3).map((r) => (
                    <RequestCard
                      key={r.id}
                      r={r}
                      userId={user.id}
                      href={requestPath(r.id, preview)}
                      go={go}
                    />
                  ))}
                </div>
              ) : (
                <p className="n-note">
                  You're all caught up. New requests appear here.
                </p>
              )}
            </section>
          </div>

          <div className="iw-col">
            <section
              className="n-card is-pad iw-share"
              aria-labelledby="share-title"
            >
              <h2 id="share-title">Your booking page</h2>
              <p>Anyone with this link can book you. No account needed.</p>
              <div className="iw-linkbox">
                <Link2 size={18} aria-hidden="true" />
                <span>{link.replace(/^https?:\/\//, "")}</span>
              </div>
              <div className="iw-row">
                <button className="n-btn" onClick={share}>
                  <Share2 size={18} aria-hidden="true" /> Share
                </button>
                <a
                  className="n-btn is-secondary"
                  href={"/inspectors/" + user.id}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink size={18} aria-hidden="true" /> View
                </a>
              </div>
            </section>

            {(row?.status !== "complete" || reminders.length > 0) && (
              <section
                className="n-card is-pad iw-block"
                aria-label="Needs attention"
              >
                <h2>Needs your attention</h2>
                <ul className="n-list iw-todo">
                  {row?.status !== "complete" && (
                    <li>
                      <span>
                        <strong>Finish your profile</strong>
                        <small>
                          {pct}% done. Clients can book you once it's complete
                          and published.
                        </small>
                      </span>
                      <button className="n-btn is-small" onClick={() => edit()}>
                        Continue
                      </button>
                    </li>
                  )}
                  {reminders.map((x) => (
                    <li key={x.name}>
                      <span>
                        <strong>{x.message}</strong>
                        <small>Update the date in your credentials.</small>
                      </span>
                      <button
                        className="n-btn is-small is-secondary"
                        onClick={() => edit(4)}
                      >
                        Update
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="iw-block" aria-label="At a glance">
              <h2>At a glance</h2>
              <dl className="iw-glance">
                <div>
                  <dt>Upcoming</dt>
                  <dd>
                    {
                      list.filter((r) =>
                        ["confirmed", "in_progress"].includes(r.status),
                      ).length
                    }
                  </dd>
                </div>
                <div>
                  <dt>New</dt>
                  <dd>{fresh.length}</dd>
                </div>
                <div>
                  <dt>Rating</dt>
                  <dd>
                    {reviewSummary.total
                      ? averageText(reviewSummary.average)
                      : "—"}
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      </>
    );
  } else if (view === "requests") {
    const filters = INBOX_FILTERS.inspector;
    const shown = list.filter((r) => inFilter(r, filter));
    body = (
      <>
        <header className="n-page-head">
          <div>
            <h1>Requests</h1>
            <p>Everything booked through your page, newest first.</p>
          </div>
        </header>
        {messages}
        <div className="n-chips iw-filters" role="group" aria-label="Show">
          {filters.map(([f, label]) => {
            const count = list.filter((r) => inFilter(r, f)).length;
            return (
              <button
                key={f}
                className="n-chip"
                aria-pressed={f === filter}
                onClick={() => setFilter(f)}
              >
                {label}
                {f !== "all" && count > 0 && (
                  <span className="n-count">{count}</span>
                )}
              </button>
            );
          })}
        </div>
        {requests === null ? (
          <div className="iw-reqs">
            <span className="n-skeleton" />
            <span className="n-skeleton" />
          </div>
        ) : requestError ? (
          <div className="n-alert">
            {requestError}
            <button
              className="n-btn is-small is-secondary"
              onClick={loadRequests}
            >
              Try again
            </button>
          </div>
        ) : shown.length ? (
          <div className="iw-reqs">
            {shown.map((r) => (
              <RequestCard
                key={r.id}
                r={r}
                userId={user.id}
                href={requestPath(r.id, preview)}
                go={go}
              />
            ))}
          </div>
        ) : (
          <div className="n-empty">
            <h3>
              {filter === "new"
                ? "No new requests"
                : filter === "upcoming"
                  ? "Nothing booked yet"
                  : "Nothing here yet"}
            </h3>
            <p>
              Share your booking page so clients can send you requests. They
              don't need an account.
            </p>
            <button className="n-btn" onClick={share}>
              <Share2 size={18} aria-hidden="true" /> Share booking page
            </button>
          </div>
        )}
      </>
    );
  } else if (view === "calendar") {
    const selected = day || today;
    const jobs = byDay[selected] || [];
    const state = availabilityOn(data, selected);
    body = (
      <>
        <header className="n-page-head">
          <div>
            <h1>Calendar</h1>
            <p>
              {zoneLabel(data.timezone)} ·{" "}
              {accepting ? "Taking requests" : "Requests paused"}
            </p>
          </div>
          <a
            className="n-btn is-secondary is-small"
            href={inspectorPath("account", preview) + "#hours"}
            onClick={(e) => {
              e.preventDefault();
              go(inspectorPath("account", preview));
            }}
          >
            <Pencil size={16} aria-hidden="true" /> Hours & time off
          </a>
        </header>
        {messages}
        <div className="iw-cal">
          <MonthCalendar
            data={data}
            today={today}
            byDay={byDay}
            selected={selected}
            onSelect={setDay}
          />
          <section className="n-section" aria-labelledby="day-title">
            <div className="n-section-head">
              <h2 id="day-title">
                {new Intl.DateTimeFormat("en-US", {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                  timeZone: "UTC",
                }).format(new Date(selected + "T12:00:00Z"))}
              </h2>
              <span className="n-muted">
                {state.label}
                {state.kind === "working" ? " · " + state.detail : ""}
              </span>
            </div>
            {jobs.length ? (
              <div className="iw-reqs">
                {jobs.map((r) => (
                  <RequestCard
                    key={r.id}
                    r={r}
                    userId={user.id}
                    href={requestPath(r.id, preview)}
                    go={go}
                  />
                ))}
              </div>
            ) : (
              <p className="n-note">No inspections on this day.</p>
            )}
          </section>
        </div>
      </>
    );
  } else if (view === "profile") {
    body = (
      <>
        <header className="n-page-head">
          <div>
            <h1>Booking page</h1>
            <p>What clients see when you share your link.</p>
          </div>
        </header>
        {messages}
        <div className="iw-profile">
          <div className="iw-col">
            <section className="n-card is-pad iw-share">
              <h2>Your link</h2>
              <div className="iw-linkbox">
                <Link2 size={18} aria-hidden="true" />
                <span>{link.replace(/^https?:\/\//, "")}</span>
              </div>
              <div className="iw-row">
                <button className="n-btn" onClick={share}>
                  <Share2 size={18} aria-hidden="true" /> Share
                </button>
                <button
                  className="n-btn is-secondary"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(link);
                      setShared("Link copied.");
                    } catch {
                      setShared("Copy this link: " + link);
                    }
                  }}
                >
                  <Copy size={18} aria-hidden="true" /> Copy
                </button>
                <a
                  className="n-btn is-secondary"
                  href={"/inspectors/" + user.id}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink size={18} aria-hidden="true" /> View page
                </a>
              </div>
              <p className="n-muted iw-small">
                Put it in your email signature, your website's "Book now" button
                and your Google Business profile.
              </p>
            </section>
            {!preview && <ListingSettings user={user} />}
          </div>
          <div className="iw-col">
            <section className="n-card iw-block">
              <header className="iw-block-head">
                <h2>Your profile</h2>
                <span className="n-muted">{pct}% complete</span>
              </header>
              <ul className="n-list iw-sections">
                {STEPS.slice(0, 5).map((title, step) => {
                  const ok = validateStep(data, step).length === 0;
                  return (
                    <li key={title}>
                      <button onClick={() => edit(step)}>
                        <span className={"iw-check" + (ok ? " is-ok" : "")}>
                          {ok ? (
                            <Check size={15} aria-hidden="true" />
                          ) : (
                            step + 1
                          )}
                        </span>
                        <span>
                          <strong>{title}</strong>
                          <small>
                            {
                              [
                                "Name, phone, company, languages",
                                "Inspections you offer, property types",
                                "Base city, service areas, time zone",
                                "Prices, working hours, daily limit",
                                "Licence and insurance",
                              ][step]
                            }
                          </small>
                        </span>
                        <ChevronRight size={18} aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
            <section className="n-card is-pad iw-block">
              <header className="iw-block-head">
                <h2>Reviews</h2>
                {waiting > 0 && (
                  <span className="n-badge is-requested">
                    {waiting} to reply
                  </span>
                )}
              </header>
              <p className="iw-rating">
                <Star size={22} aria-hidden="true" />
                <strong>
                  {reviewSummary.total
                    ? averageText(reviewSummary.average)
                    : "—"}
                </strong>
                <span>
                  {reviewSummary.total
                    ? `${reviewSummary.total} review${reviewSummary.total === 1 ? "" : "s"}`
                    : "No reviews yet. Clients get a rating link by email after their report."}
                </span>
              </p>
              <a
                className="n-btn is-secondary"
                href={(preview ? "/dev/inspector-" : "/inspector/") + "reviews"}
                onClick={(e) => {
                  e.preventDefault();
                  go((preview ? "/dev/inspector-" : "/inspector/") + "reviews");
                }}
              >
                Read and reply <ArrowRight size={18} aria-hidden="true" />
              </a>
            </section>
          </div>
        </div>
      </>
    );
  } else if (view === "reviews") {
    body = (
      <>
        <header className="n-page-head">
          <div>
            <h1>Reviews</h1>
            <p>
              Clients rate you from a link in their report email. Reviews show
              on your booking page; you can reply in public.
            </p>
          </div>
        </header>
        <InspectorReviews
          api={reviewApi}
          onChange={(list) => setReviewList(list)}
        />
      </>
    );
  } else {
    // Account
    const zones = zonesFor(data.country);
    body = (
      <>
        <header className="n-page-head">
          <div>
            <h1>Account</h1>
            <p>{user.email}</p>
          </div>
          <button className="n-btn is-secondary is-small" onClick={signOut}>
            Log out
          </button>
        </header>
        {messages}
        <div className="iw-account">
          <form
            className="iw-col"
            onSubmit={(e) => {
              e.preventDefault();
              persist(data, "Your hours are saved.");
            }}
          >
            <fieldset disabled={busy} className="iw-col">
              <section className="n-card is-pad iw-block">
                <header className="iw-block-head">
                  <h2>Availability</h2>
                  {availabilityButton}
                </header>
                <p className="n-muted">
                  When paused, your booking page says you're not taking
                  requests. Inspections already booked stay as they are.
                </p>
                {published !== null && (
                  <div className="iw-block-head iw-live-row">
                    <span>
                      <strong>
                        Booking page {published ? "is live" : "is hidden"}
                      </strong>
                      <small className="n-muted">
                        {published
                          ? "Anyone with your link can open it and book."
                          : 'Your link shows "not available" until you make it live.'}
                      </small>
                    </span>
                    <button
                      type="button"
                      className={
                        "n-btn is-small" + (published ? " is-secondary" : "")
                      }
                      onClick={() => setLive(!published)}
                    >
                      {published ? "Hide page" : "Make it live"}
                    </button>
                  </div>
                )}
              </section>
              <section className="n-card is-pad iw-block" id="hours">
                <h2>Working week</h2>
                <label className="n-field">
                  <span>Time zone</span>
                  <select
                    value={data.timezone}
                    onChange={(e) => update("timezone", e.target.value)}
                  >
                    {!zones.includes(data.timezone) && (
                      <option value={data.timezone}>{data.timezone}</option>
                    )}
                    {zones.map((z) => (
                      <option key={z} value={z}>
                        {zoneLabel(z)}
                      </option>
                    ))}
                  </select>
                </label>
                <ul className="n-list iw-week-list">
                  {DAYS.map((d) => {
                    const h = data.schedule[d];
                    const set = (patch) =>
                      update("schedule", {
                        ...data.schedule,
                        [d]: { ...h, ...patch },
                      });
                    return (
                      <li key={d} className={h.enabled ? "" : "is-off"}>
                        <label className="iw-day-toggle">
                          <input
                            type="checkbox"
                            role="switch"
                            checked={h.enabled}
                            onChange={(e) => set({ enabled: e.target.checked })}
                          />
                          <span className="iw-day-long">{d}</span>
                          <span className="iw-day-short" aria-hidden="true">
                            {d.slice(0, 3)}
                          </span>
                        </label>
                        {h.enabled ? (
                          <span className="iw-hours">
                            <input
                              type="time"
                              aria-label={`${d} start`}
                              value={h.start}
                              onChange={(e) => set({ start: e.target.value })}
                            />
                            <span aria-hidden="true">–</span>
                            <input
                              type="time"
                              aria-label={`${d} end`}
                              value={h.end}
                              onChange={(e) => set({ end: e.target.value })}
                            />
                          </span>
                        ) : (
                          <span className="n-muted">Day off</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <details className="iw-more">
                  <summary>
                    Daily limit, travel time and report turnaround
                  </summary>
                  <div className="iw-fields">
                    {[
                      ["capacity", "Inspections per day", 1, 20],
                      ["buffer", "Travel time between (minutes)", 0, 480],
                      ["turnaround", "Report ready in (business days)", 1, 30],
                    ].map(([key, label, min, max]) => (
                      <label key={key} className="n-field">
                        <span>{label}</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          required
                          min={min}
                          max={max}
                          value={data[key]}
                          onChange={(e) => update(key, e.target.value)}
                        />
                      </label>
                    ))}
                  </div>
                </details>
              </section>
              <section className="n-card is-pad iw-block">
                <h2>Time off</h2>
                <div className="iw-fields">
                  <label className="n-field">
                    <span>From</span>
                    <input
                      type="date"
                      value={away.from}
                      onChange={(e) =>
                        setAway({ ...away, from: e.target.value })
                      }
                    />
                  </label>
                  <label className="n-field">
                    <span>Until</span>
                    <input
                      type="date"
                      min={away.from}
                      value={away.to}
                      onChange={(e) => setAway({ ...away, to: e.target.value })}
                    />
                  </label>
                </div>
                <label className="n-field">
                  <span>Private note (optional)</span>
                  <input
                    maxLength={160}
                    value={away.reason}
                    onChange={(e) =>
                      setAway({ ...away, reason: e.target.value })
                    }
                  />
                </label>
                <button
                  className="n-btn is-secondary"
                  type="button"
                  disabled={!away.from || !away.to || away.from > away.to}
                  onClick={() => {
                    update("blockedDates", [...data.blockedDates, away]);
                    setAway({ from: "", to: "", reason: "" });
                  }}
                >
                  <Plus size={18} aria-hidden="true" /> Add time off
                </button>
                {data.blockedDates.length > 0 && (
                  <ul className="n-list iw-timeoff">
                    {data.blockedDates.map((x, i) => (
                      <li key={`${x.from}-${i}`}>
                        <span>
                          <strong>
                            {x.from} – {x.to}
                          </strong>
                          <small>{x.reason || "Time off"}</small>
                        </span>
                        <button
                          type="button"
                          className="n-btn is-ghost is-small"
                          aria-label={`Remove time off ${x.from}`}
                          onClick={() =>
                            update(
                              "blockedDates",
                              data.blockedDates.filter((_, n) => n !== i),
                            )
                          }
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              {dirty && (
                <div className="n-actionbar">
                  <button
                    type="button"
                    className="n-btn is-secondary"
                    onClick={() => {
                      setData(hydrateProfile(row?.data, user));
                      setDirty(false);
                    }}
                  >
                    Undo
                  </button>
                  <button className="n-btn">
                    {busy ? "Saving…" : "Save changes"}
                  </button>
                </div>
              )}
            </fieldset>
          </form>
          <div className="iw-col">
            <section className="n-card is-pad iw-block">
              <h2>Email alerts</h2>
              <EmailAlertSettings
                role="inspector"
                email={user.email}
                api={preview ? previewAlerts : undefined}
              />
            </section>
            <PasswordForm preview={preview} />
            <section className="n-card is-pad iw-block">
              <h2>Business details</h2>
              <p className="n-muted">
                {data.company || "Independent inspector"} ·{" "}
                {data.phone || "No phone added"}
              </p>
              <button className="n-btn is-secondary" onClick={() => edit(0)}>
                <Pencil size={16} aria-hidden="true" /> Edit business details
              </button>
            </section>
            {/* HIDDEN until live: the "Payouts" and "Account controls" panels
                described features that are not connected yet. */}
          </div>
        </div>
      </>
    );
  }

  return (
    <InspectorShell
      user={user}
      name={name}
      active={view === "reviews" ? "profile" : view}
      go={go}
      preview={preview}
      onLogout={signOut}
      counts={{ requests: fresh.length }}
      onShare={share}
    >
      <main className="n-main" id="main">
        {body}
      </main>
    </InspectorShell>
  );
}
