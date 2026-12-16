/*
THE CLIENT'S INSPECTION PAGE (/r/<token>): the private link in every email to
a client without an account. Shows where the inspection stands (the progress steps),
when and where, the fee, a new time the inspector suggested (the client
answers the inspector by phone or email), the report download (a link that works for 7 days)
and, after the report, a short rating of the inspector.
Data: guest_request and save_guest_review (supabase/08-inspector-only.sql).
*/
import React, { useEffect, useState } from "react";
import { CalendarClock, CircleAlert, Download, Mail, Star } from "lucide-react";
import PublicFrame from "../components/PublicFrame.jsx";
import ProgressSteps from "../components/ProgressSteps.jsx";
import { ProfileAvatar, profileApi } from "../components/PublicProfile.jsx";
import { money } from "../model/booking-model.js";
import { bookingError } from "../services/booking-service.js";
import { service } from "../services/api.js";
import { zoneLabel } from "../../inspector-profile/inspector-model.js";
import {
  shortDate,
  whenLabel,
} from "../../inspector-workspace/workspace-model.js";
import { RATING_WORDS } from "../../reviews/review-model.js";

function Review({ token, page, api, onSaved }) {
  const [stars, setStars] = useState(page.review?.rating || 0),
    [hover, setHover] = useState(0),
    [comment, setComment] = useState(page.review?.body || ""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(!!page.review);
  const first = page.inspectorName.split(" ")[0];
  if (saved && page.review)
    return (
      <section className="gr-section" id="review" aria-labelledby="gr-review">
        <h2 id="gr-review">Thanks for your rating</h2>
        <p
          className="gr-stars"
          aria-label={`You gave ${page.review.rating} stars`}
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <span key={n} className={n <= page.review.rating ? "is-lit" : ""}>
              <Star size={22} aria-hidden="true" />
            </span>
          ))}
        </p>
        {page.review.body && <p>"{page.review.body}"</p>}
        {page.review.reply && (
          <p className="n-note">
            <strong>{first} replied:</strong> {page.review.reply}
          </p>
        )}
        {page.canReview && (
          <button
            className="n-btn is-secondary"
            onClick={() => setSaved(false)}
          >
            Change my rating
          </button>
        )}
      </section>
    );
  if (!page.canReview) return null;
  return (
    <form
      className="gr-section"
      id="review"
      aria-labelledby="gr-review"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!stars) {
          setError("Choose 1 to 5 stars.");
          return;
        }
        setBusy(true);
        setError("");
        try {
          const review = await api.guestReview(token, stars, comment.trim());
          onSaved(review);
          setSaved(true);
        } catch (err) {
          setError(bookingError(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 id="gr-review">How did {first} do?</h2>
      <p>
        Your rating shows on {first}'s booking page with your first name and
        city.
      </p>
      <div className="gr-stars" role="radiogroup" aria-label="Stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            type="button"
            key={n}
            role="radio"
            aria-checked={stars === n}
            aria-label={`${n} star${n === 1 ? "" : "s"}: ${RATING_WORDS?.[n - 1] || ""}`}
            className={n <= (hover || stars) ? "is-lit" : ""}
            onMouseEnter={() => setHover(n)}
            onMouseLeave={() => setHover(0)}
            onClick={() => setStars(n)}
          >
            <Star size={24} aria-hidden="true" />
          </button>
        ))}
      </div>
      <label className="n-field">
        <span>A few words (optional)</span>
        <textarea
          value={comment}
          maxLength={1000}
          onChange={(e) => setComment(e.target.value)}
        />
      </label>
      {error && (
        <p className="n-alert" role="alert">
          <CircleAlert size={18} aria-hidden="true" /> {error}
        </p>
      )}
      <button className={"n-btn" + (busy ? " is-busy" : "")} disabled={busy}>
        {busy ? "Saving…" : "Send rating"}
      </button>
    </form>
  );
}

export default function GuestRequestPage({
  token,
  api = service,
  photos = profileApi,
}) {
  const [page, setPage] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    api
      .guestRequest(token)
      .then((p) => live && setPage(p))
      .catch((e) => live && setError(bookingError(e)));
    return () => {
      live = false;
    };
  }, [token, api]);
  useEffect(() => {
    if (page)
      document.title = `Your inspection with ${page.inspectorName} | NIDEL Inspect`;
    if (page && location.hash === "#review")
      requestAnimationFrame(() =>
        document.getElementById("review")?.scrollIntoView({ block: "start" }),
      );
  }, [page]);

  if (error)
    return (
      <PublicFrame>
        <main className="gr">
          <div className="n-empty">
            <h3>This link doesn't work</h3>
            <p>{error}</p>
          </div>
        </main>
      </PublicFrame>
    );
  if (!page)
    return (
      <PublicFrame footer={false}>
        <main className="gr" role="status" aria-label="Loading">
          <span className="n-skeleton" style={{ height: 60 }} />
          <span className="n-skeleton" style={{ height: 92 }} />
          <span className="n-skeleton" style={{ height: 180 }} />
        </main>
      </PublicFrame>
    );
  const first = page.inspectorName.split(" ")[0];
  const when = whenLabel(page.startsAt, page.timezone);
  const offer = page.status === "proposed" ? page.proposal : null;
  const headline = {
    requested: [
      `Waiting for ${first} to confirm`,
      `You asked for ${when}. ${first} will confirm the time and the fee by email.`,
    ],
    proposed: offer
      ? [
          `${first} suggested a new time`,
          `Does ${whenLabel(offer.startsAt, page.timezone)} work for you? Let ${first} know.`,
        ]
      : [
          `Waiting for ${first} to confirm`,
          `${first} will confirm the time and the fee by email.`,
        ],
    confirmed: [
      `Booked for ${when}`,
      `${first} will meet you at ${page.address}.`,
    ],
    in_progress: [
      "Your inspection is under way",
      `${first} is at the property. You'll get an email when the report is ready.`,
    ],
    completed: [
      "Your report is ready",
      "Download it below and save a copy. The download link works for 7 days.",
    ],
    declined: [
      `${first} can't take this inspection`,
      page.closedNote || "You can ask another inspector.",
    ],
    cancelled: ["This inspection was cancelled", page.closedNote || ""],
  }[page.status] || ["Your inspection", ""];
  const reports = Object.entries(page.reports || {});
  return (
    <PublicFrame>
      <main className="gr">
        <a
          className="gb-who"
          href={`/inspectors/${page.inspectorId}`}
          style={{ textDecoration: "none", color: "inherit" }}
        >
          <ProfileAvatar
            name={page.inspectorName}
            path={page.inspectorPhoto}
            api={photos}
          />
          <p>
            Your inspector
            <strong>{page.inspectorName}</strong>
          </p>
        </a>
        <header className="gr-head">
          <h1>{headline[0]}</h1>
          {headline[1] && <p>{headline[1]}</p>}
        </header>
        <ProgressSteps
          request={{
            status: page.status,
            requestedAt: page.requestedAt,
            confirmedAt: page.confirmedAt,
            startedAt: page.startedAt,
            reportAt: page.reportAt,
            timezone: page.timezone,
          }}
          waitingText="Your reply"
        />
        {offer && (
          <section className="gr-section" aria-labelledby="gr-offer">
            <h2 id="gr-offer">
              <CalendarClock size={20} aria-hidden="true" /> Suggested time
            </h2>
            <dl className="n-grid">
              <div>
                <dt>New time</dt>
                <dd>
                  {whenLabel(offer.startsAt, page.timezone)}
                  <small
                    className="n-muted"
                    style={{ display: "block", fontWeight: 500 }}
                  >
                    {zoneLabel(page.timezone)}
                  </small>
                </dd>
              </div>
              <div>
                <dt>Total fee</dt>
                <dd>{money(offer.price, page.currency, true)}</dd>
              </div>
            </dl>
            {offer.message && (
              <p className="n-note">
                <strong>{first} says:</strong> {offer.message}
              </p>
            )}
            <p>
              Call or email {first} to say yes, or to ask for another time.
              Nothing is booked until {first} confirms, and you'll get an email
              when they do.
            </p>
            {offer.inspectorEmail && (
              <a
                className="n-btn is-secondary"
                href={
                  "mailto:" +
                  offer.inspectorEmail +
                  "?subject=" +
                  encodeURIComponent("Inspection at " + page.address)
                }
              >
                <Mail size={18} aria-hidden="true" /> {offer.inspectorEmail}
              </a>
            )}
          </section>
        )}
        {page.status === "completed" && (
          <section
            className="gr-section gr-report"
            aria-labelledby="gr-reports"
          >
            <h2 id="gr-reports">Your report</h2>
            {reports.length ? (
              <>
                {reports.map(([kind, link]) => (
                  <a
                    key={kind}
                    className="n-btn is-block"
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Download size={18} aria-hidden="true" /> Download the{" "}
                    {kind === "professional" ? "professional" : ""} report (PDF)
                  </a>
                ))}
                <p className="gb-fine">
                  Link works until{" "}
                  {shortDate(reports[0][1].expires, page.timezone)}.
                  {page.reportNumber && ` Report no. ${page.reportNumber}.`}
                </p>
              </>
            ) : (
              <p>
                {page.reportsExpired
                  ? `The download link has expired. Ask ${first} to send it again.`
                  : `${first} is sending the download link. Check your email in a few minutes.`}
              </p>
            )}
          </section>
        )}
        <section className="gr-section" aria-labelledby="gr-details">
          <h2 id="gr-details">Details</h2>
          <dl className="n-grid">
            <div>
              <dt>Property</dt>
              <dd>
                {page.address}, {page.city}
              </dd>
            </div>
            <div>
              <dt>
                {["requested", "proposed"].includes(page.status)
                  ? "Asked for"
                  : "When"}
              </dt>
              <dd>
                {when}
                <small
                  className="n-muted"
                  style={{ display: "block", fontWeight: 500 }}
                >
                  {zoneLabel(page.timezone)}
                </small>
              </dd>
            </div>
            <div>
              <dt>Inspection</dt>
              <dd>{(page.services || []).join(" + ")}</dd>
            </div>
            <div>
              <dt>Fee</dt>
              <dd>
                {page.price != null
                  ? money(page.price, page.currency, true)
                  : "Confirmed by " + first}
              </dd>
            </div>
          </dl>
          <p className="gb-fine">
            Payment is arranged directly with {first}. To change anything,
            contact {first}.
          </p>
        </section>
        <Review
          token={token}
          page={page}
          api={api}
          onSaved={(review) => setPage({ ...page, review })}
        />
      </main>
    </PublicFrame>
  );
}
