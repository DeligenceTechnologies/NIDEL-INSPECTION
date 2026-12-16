/*
ONE REQUEST, FOR THE INSPECTOR (/inspector/inspections/<id>): the progress steps,
when and where, the client's contact details, what to inspect, files, the
activity, and the next step:
- a new request: confirm a time and fee (the client gets an email), suggest
  another time, or decline;
- a suggested time: the client got an email and answers the inspector by
  phone or email; the inspector marks the answer (accepted books it);
- confirmed: start the inspection, change the time or fee, suggest a new
  time, or cancel;
- in progress: add the report;
- report sent: open, replace or delete it, and send the client a new 7-day
  download link.
Requests from clients who still have an account (made before NIDEL became
inspector-only) keep the old proposal, message and question steps.
*/
import "../styles/bookings.css";
import "../styles/inspector-request.css";
import React, { lazy, Suspense, useEffect, useState } from "react";
import {
  ArrowLeft,
  CalendarClock,
  Check,
  CircleAlert,
  FileText,
  Mail,
  MessageSquare,
  Navigation,
  Phone,
  Play,
  RefreshCw,
  Upload,
} from "lucide-react";
import CustomReportDialog from "./CustomReportDialog.jsx";
import InspectionStartDialog from "./InspectionStartDialog.jsx";
import { RequestSupportingData } from "./RequestSupportingData.jsx";
import MessageThread from "./MessageThread.jsx";
import ProgressSteps from "./ProgressSteps.jsx";
import {
  allowedActions,
  badgeFor,
  eventName,
  isGuest,
  money,
  requestTimes,
  selectedServices,
  timeParts,
} from "../model/booking-model.js";
import { bookingError } from "../services/booking-service.js";
import { reportService } from "../services/api.js";
import { isComputer } from "../../inspection-report/model/device.js";
import { openPage } from "../../../lib/navigation.js";
import { openPendingTab } from "../../../lib/new-tab.js";
import { zoneLabel } from "../../inspector-profile/inspector-model.js";
import {
  mapsLink,
  shortDate,
  telLink,
  whenLabel,
} from "../../inspector-workspace/workspace-model.js";

const ReportPlanDialog = lazy(
  () => import("../../inspection-report/components/ReportPlanDialog.jsx"),
);

const hoursBetween = (r) =>
  String((Date.parse(r.ends_at) - Date.parse(r.starts_at)) / 3600000);

function Field({ label, hint, error, children }) {
  return (
    <label className={"n-field" + (error ? " has-error" : "")}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
      {error && (
        <span className="n-error">
          <CircleAlert size={16} aria-hidden="true" /> {error}
        </span>
      )}
    </label>
  );
}

export default function InspectorRequest({
  request: r,
  user,
  api,
  onChange,
  backHref = "/inspector/requests",
  go = (to) => openPage(to),
}) {
  const [events, setEvents] = useState([]),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [form, setForm] = useState(""), // confirm | decline | cancel | delete | propose | guest_accepted | guest_declined
    [note, setNote] = useState(""),
    [dialog, setDialog] = useState(null),
    [reportKind, setReportKind] = useState("basic"),
    [revision, setRevision] = useState(0),
    [slot, setSlot] = useState(() => ({
      ...timeParts(r.starts_at, r.timezone),
      duration: hoursBetween(r),
      timezone: r.timezone,
      price: r.price ?? "",
    }));
  useEffect(() => {
    let live = true;
    api
      .events(r.id)
      .then((v) => live && setEvents(v || []))
      .catch((e) => live && setError(bookingError(e)));
    return () => {
      live = false;
    };
  }, [r.id, r.version, api, revision]);
  const guest = isGuest(r);
  const actions = allowedActions(r, user.id);
  const badge = badgeFor(r, user.id);
  const d = r.details || {};
  const currency = r.currency || "CAD";
  const confirmed =
    ["confirmed", "in_progress", "completed"].includes(r.status) ||
    r.prior_status === "confirmed";
  const hasReport = !!(r.report_path || r.professional_report_path);
  const links = r.client_report_links || {};
  const firstName = (d.contactName || r.client_name || "the client").split(
    " ",
  )[0];
  const proposal = r.status === "proposed" ? r.proposal : null;

  function openForm(name) {
    setError("");
    setNotice("");
    setNote("");
    if (name === "confirm" || name === "propose")
      setSlot({
        ...timeParts(r.starts_at, r.timezone),
        duration: hoursBetween(r),
        timezone: r.timezone,
        price: r.price ?? "",
      });
    setForm(name);
    requestAnimationFrame(() =>
      document
        .getElementById("ir-form")
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
    );
  }
  async function run(fn, done) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const next = await fn();
      if (next) onChange(next);
      setForm("");
      setNote("");
      if (done) setNotice(done);
    } catch (e) {
      setError(bookingError(e));
    } finally {
      setBusy(false);
    }
  }
  function submit(e) {
    e.preventDefault();
    if (form === "confirm" || form === "propose") {
      const price = Number(slot.price);
      if (slot.price === "" || !Number.isFinite(price) || price < 0) {
        setError("Enter the total fee.");
        return;
      }
      let times;
      try {
        times = requestTimes(slot);
      } catch (err) {
        setError(err.message);
        return;
      }
      if (form === "confirm")
        return run(
          () => api.confirmGuest(r, { ...times, price }),
          `Confirmed. ${r.client_name.split(" ")[0]} gets an email with the time and fee.`,
        );
      if (guest)
        return run(
          () => api.proposeGuest(r, { ...times, price }, note),
          `Sent. ${firstName} gets an email with the new time and fee. When they reply, mark their answer here.`,
        );
      return run(() => api.act(r, "propose", note, { ...times, price }));
    }
    if (form === "guest_accepted" || form === "guest_declined")
      return run(
        () => api.answerGuest(r, form === "guest_accepted", note),
        form === "guest_accepted"
          ? `Booked. ${firstName} gets a confirmation email.`
          : "Noted. Confirm the asked time, suggest another one, or decline.",
      );
    if (form === "delete")
      return run(() =>
        reportKind === "professional"
          ? api.removeProfessionalReport(r, note)
          : api.removeReport(r, note),
      );
    return run(
      () => api.act(r, form, note),
      form === "decline"
        ? "Declined. The client gets an email."
        : form === "cancel"
          ? "Cancelled. The client gets an email."
          : "",
    );
  }
  // Reports open in a new tab (opened straight away so the browser allows
  // it; the link inside is private and short-lived).
  async function openReport(kind) {
    const path =
      kind === "professional" ? r.professional_report_path : r.report_path;
    const tab = openPendingTab();
    setBusy(true);
    setError("");
    try {
      const link = await api.reportLink(path);
      if (!tab.show(link))
        setNotice(
          "Your browser blocked the new tab. Allow pop-ups for NIDEL and try again.",
        );
    } catch (e) {
      tab.close();
      setError(bookingError(e));
    } finally {
      setBusy(false);
    }
  }
  async function resendLink(kind) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.shareGuestReport(r, kind, true);
      setNotice("A new 7-day download link is on its way to the client.");
      setRevision((v) => v + 1);
      onChange({ ...r });
    } catch (e) {
      setError(bookingError(e));
    } finally {
      setBusy(false);
    }
  }
  function startOrReport(kind) {
    setForm("");
    setError("");
    setDialog(kind);
  }

  // What the side panel says and offers.
  const step =
    r.status === "requested"
      ? {
          title: "Review this request",
          text: guest
            ? "Check the address and the scope, then confirm a time and your total fee. The client gets an email straight away."
            : "Propose a time and total fee. The client accepts it in NIDEL.",
        }
      : r.status === "proposed" && guest
        ? {
            title: `Waiting for ${firstName}'s answer`,
            text: `You suggested ${whenLabel(proposal?.starts_at, r.timezone)} · ${money(proposal?.price, currency)}${
              proposal?.sent_at
                ? ` on ${shortDate(proposal.sent_at, r.timezone)}`
                : ""
            }. ${firstName} got an email and will call or email you. When they answer, mark it here.`,
          }
        : r.status === "proposed"
          ? {
              title:
                r.proposed_by === user.id
                  ? "Waiting for the client"
                  : "The client proposed a change",
              text: `${whenLabel(r.proposal?.starts_at, r.timezone)} · ${money(r.proposal?.price, currency)}`,
            }
          : r.status === "confirmed"
            ? {
                title: "Booked",
                text: `${whenLabel(r.starts_at, r.timezone)} · ${money(r.price, currency)}. When you arrive, start the inspection.`,
              }
            : r.status === "in_progress"
              ? {
                  title: "Inspection in progress",
                  text: "Build the report with the camera or on a computer, or upload a PDF you made elsewhere.",
                }
              : r.status === "completed"
                ? {
                    title: "Report sent",
                    text: guest
                      ? "The client downloads the report from the link in their email. The link works for 7 days."
                      : "The client can open the report in NIDEL.",
                  }
                : {
                    title:
                      r.status === "declined"
                        ? "You declined this request"
                        : "Cancelled",
                    text:
                      events
                        .filter((e) => ["decline", "cancel"].includes(e.action))
                        .slice(-1)[0]?.note || "This request is closed.",
                  };

  const primary = actions.includes("guest_accepted")
    ? {
        label: "Client accepted new time",
        icon: Check,
        onClick: () => openForm("guest_accepted"),
      }
    : actions.includes("start")
      ? {
          label: "Start inspection",
          icon: Play,
          onClick: () => startOrReport("start"),
        }
      : actions.includes("deliver")
        ? {
            label: "Add the report",
            icon: Upload,
            onClick: () => startOrReport("report"),
          }
        : actions.includes("confirm") && r.status === "requested"
          ? {
              label: "Confirm time & fee",
              icon: Check,
              onClick: () => openForm("confirm"),
            }
          : actions.includes("propose") && r.status === "requested"
            ? {
                label: "Propose time & fee",
                icon: CalendarClock,
                onClick: () => openForm("propose"),
              }
            : null;

  const panel = (
    <section className="ir-step" aria-labelledby="ir-step-title">
      <h2 id="ir-step-title">{step.title}</h2>
      <p>{step.text}</p>
      {error && (
        <p className="n-alert" role="alert">
          <CircleAlert size={18} aria-hidden="true" /> {error}
        </p>
      )}
      {notice && (
        <p className="n-ok" role="status">
          <Check size={18} aria-hidden="true" /> {notice}
        </p>
      )}
      {primary && !form && (
        <button
          className="n-btn is-block ir-primary-desk"
          disabled={busy}
          onClick={primary.onClick}
        >
          <primary.icon size={18} aria-hidden="true" /> {primary.label}
        </button>
      )}
      <div className="ir-more-actions">
        {actions.includes("confirm") && r.status === "confirmed" && (
          <button
            className="n-btn is-secondary"
            disabled={busy}
            onClick={() => openForm("confirm")}
          >
            <CalendarClock size={18} aria-hidden="true" /> Change time or fee
          </button>
        )}
        {actions.includes("propose") &&
          (r.status === "confirmed" || (guest && r.status === "requested")) && (
            <button
              className="n-btn is-secondary"
              disabled={busy}
              onClick={() => openForm("propose")}
            >
              <CalendarClock size={18} aria-hidden="true" />{" "}
              {guest ? "Suggest a new time" : "Propose a new time or fee"}
            </button>
          )}
        {actions.includes("guest_declined") && (
          <button
            className="n-btn is-secondary"
            disabled={busy}
            onClick={() => openForm("guest_declined")}
          >
            Client said no
          </button>
        )}
        {actions.includes("withdraw_proposal") && (
          <button
            className={"n-btn " + (guest ? "is-ghost" : "is-secondary")}
            disabled={busy}
            onClick={() =>
              run(
                () => api.act(r, "withdraw_proposal"),
                guest
                  ? `Withdrawn. ${firstName} gets an email that nothing has changed.`
                  : "",
              )
            }
          >
            {guest ? "Withdraw suggestion" : "Withdraw proposal"}
          </button>
        )}
        {actions.includes("approve") && (
          <button
            className="n-btn"
            disabled={busy}
            onClick={() => run(() => api.act(r, "approve"))}
          >
            Accept change
          </button>
        )}
        {actions.includes("reject_proposal") && (
          <button
            className="n-btn is-secondary"
            disabled={busy}
            onClick={() => run(() => api.act(r, "reject_proposal"))}
          >
            Decline change
          </button>
        )}
        {hasReport && (
          <>
            {r.report_path && (
              <button
                className="n-btn is-secondary"
                disabled={busy}
                onClick={() => openReport("basic")}
              >
                <FileText size={18} aria-hidden="true" /> Open basic report
              </button>
            )}
            {r.professional_report_path && (
              <button
                className="n-btn is-secondary"
                disabled={busy}
                onClick={() => openReport("professional")}
              >
                <FileText size={18} aria-hidden="true" /> Open professional
                report
              </button>
            )}
          </>
        )}
        {actions.includes("replace_report") && (
          <button
            className="n-btn is-secondary"
            disabled={busy}
            onClick={() => startOrReport("replace")}
          >
            <RefreshCw size={18} aria-hidden="true" /> Replace a report
          </button>
        )}
        {actions.includes("decline") && (
          <button
            className="n-btn is-danger"
            disabled={busy}
            onClick={() => openForm("decline")}
          >
            Decline
          </button>
        )}
        {actions.includes("cancel") && (
          <button
            className="n-btn is-danger"
            disabled={busy}
            onClick={() => openForm("cancel")}
          >
            Cancel inspection
          </button>
        )}
        {actions.includes("delete_report") && (
          <button
            className="n-btn is-danger"
            disabled={busy}
            onClick={() => {
              setReportKind(r.report_path ? "basic" : "professional");
              openForm("delete");
            }}
          >
            Delete a report
          </button>
        )}
      </div>

      {guest && r.status === "completed" && (
        <div className="ir-links">
          <h3 className="n-label">Client download links</h3>
          {[
            ["basic", "Basic report", r.report_path],
            ["professional", "Professional report", r.professional_report_path],
          ]
            .filter(([, , path]) => path)
            .map(([kind, label]) => {
              const link = links[kind];
              const live = link && Date.parse(link.expires) > Date.now();
              return (
                <div key={kind} className="ir-link">
                  <span>
                    <strong>{label}</strong>
                    <small>
                      {live
                        ? `Works until ${shortDate(link.expires, r.timezone)}`
                        : link
                          ? "Link expired"
                          : "No link yet"}
                    </small>
                  </span>
                  <button
                    className="n-btn is-small is-secondary"
                    disabled={busy}
                    onClick={() => resendLink(kind)}
                  >
                    {live ? "Send again" : "Send link"}
                  </button>
                </div>
              );
            })}
        </div>
      )}

      {form && (
        <form id="ir-form" className="ir-form" onSubmit={submit}>
          <h3>
            {form === "confirm"
              ? r.status === "confirmed"
                ? "Change the time or fee"
                : "Confirm the time and fee"
              : form === "propose"
                ? guest
                  ? "Suggest a new time"
                  : "Propose a time and fee"
                : form === "guest_accepted"
                  ? `Did ${firstName} accept?`
                  : form === "guest_declined"
                    ? `${firstName} said no`
                    : form === "decline"
                      ? "Decline this request"
                      : form === "cancel"
                        ? "Cancel this inspection"
                        : "Delete a report"}
          </h3>
          {form === "propose" && guest && (
            <p className="n-muted">
              {firstName} gets an email with this time and fee, and replies to
              you by phone or email. Nothing is booked until you mark their
              answer here.
            </p>
          )}
          {form === "guest_accepted" && proposal && (
            <p>
              Book <strong>{whenLabel(proposal.starts_at, r.timezone)}</strong>{" "}
              · {money(proposal.price, currency, true)}. {firstName} gets a
              confirmation email.
            </p>
          )}
          {form === "guest_declined" && (
            <p className="n-muted">
              The request goes back to{" "}
              {r.prior_status === "confirmed"
                ? `the booked time (${whenLabel(r.starts_at, r.timezone)})`
                : "new"}
              . No email is sent. You can then suggest another time.
            </p>
          )}
          {(form === "confirm" || form === "propose") && (
            <>
              <p className="n-muted">
                {zoneLabel(r.timezone)}.{" "}
                {d.deadline ? `Client's deadline: ${d.deadline}.` : ""}
              </p>
              <div className="ir-form-grid">
                <Field label="Date">
                  <input
                    type="date"
                    required
                    value={slot.date}
                    onChange={(e) => setSlot({ ...slot, date: e.target.value })}
                  />
                </Field>
                <Field label="Start time">
                  <input
                    type="time"
                    required
                    step={900}
                    value={slot.time}
                    onChange={(e) => setSlot({ ...slot, time: e.target.value })}
                  />
                </Field>
                <Field label="Hours on site">
                  <input
                    type="number"
                    inputMode="decimal"
                    required
                    min={0.5}
                    max={12}
                    step={0.5}
                    value={slot.duration}
                    onChange={(e) =>
                      setSlot({ ...slot, duration: e.target.value })
                    }
                  />
                </Field>
                <Field
                  label={`Total fee (${currency})`}
                  hint="Including tax and travel."
                >
                  <input
                    type="number"
                    inputMode="decimal"
                    required
                    min={0}
                    step="0.01"
                    value={slot.price}
                    onChange={(e) =>
                      setSlot({ ...slot, price: e.target.value })
                    }
                  />
                </Field>
              </div>
            </>
          )}
          {form === "delete" && (
            <div
              className="n-chips"
              role="radiogroup"
              aria-label="Which report"
            >
              {[
                ["basic", "Basic report", r.report_path],
                [
                  "professional",
                  "Professional report",
                  r.professional_report_path,
                ],
              ]
                .filter(([, , p]) => p)
                .map(([k, label]) => (
                  <button
                    type="button"
                    key={k}
                    className="n-chip"
                    aria-pressed={reportKind === k}
                    onClick={() => setReportKind(k)}
                  >
                    {label}
                  </button>
                ))}
            </div>
          )}
          {[
            "decline",
            "cancel",
            "delete",
            "propose",
            "guest_accepted",
            "guest_declined",
          ].includes(form) && (
            <Field
              label={
                form === "delete"
                  ? "Reason (optional, the client sees it)"
                  : form === "propose"
                    ? guest
                      ? `Message to ${firstName} (optional, in the email)`
                      : "Note (optional)"
                    : form === "guest_accepted" || form === "guest_declined"
                      ? "Note for your records (optional, only you see it)"
                      : "Reason (the client sees it in the email)"
              }
            >
              <textarea
                required={["decline", "cancel"].includes(form)}
                minLength={["decline", "cancel"].includes(form) ? 3 : undefined}
                maxLength={2000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
          )}
          {form === "delete" && (
            <p className="n-muted">
              The client loses access to this report straight away and the file
              is deleted.
            </p>
          )}
          <div className="iw-row">
            <button
              className={
                "n-btn" +
                (["decline", "cancel", "delete"].includes(form)
                  ? " is-danger"
                  : "")
              }
              disabled={busy}
            >
              {busy
                ? "Saving…"
                : form === "confirm"
                  ? r.status === "confirmed"
                    ? "Save & email the client"
                    : "Confirm & email the client"
                  : form === "propose"
                    ? guest
                      ? `Send to ${firstName}`
                      : "Send proposal"
                    : form === "guest_accepted"
                      ? "Yes, book it"
                      : form === "guest_declined"
                        ? "Mark as declined"
                        : form === "decline"
                          ? "Decline request"
                          : form === "cancel"
                            ? "Cancel inspection"
                            : "Delete report"}
            </button>
            <button
              type="button"
              className="n-btn is-ghost"
              onClick={() => setForm("")}
            >
              Back
            </button>
          </div>
        </form>
      )}
    </section>
  );

  const contactPhone = d.phone || "";
  const contactEmail = r.client_email || d.email || "";

  return (
    <div className="ir">
      <a
        className="ir-back"
        href={backHref}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey) return;
          e.preventDefault();
          go(backHref);
        }}
      >
        <ArrowLeft size={18} aria-hidden="true" /> Requests
      </a>
      <header className="ir-head">
        <span className={"n-badge is-" + badge.key}>{badge.label}</span>
        <h1>{d.address}</h1>
        <p>
          {[d.city, d.province, d.postal].filter(Boolean).join(", ")}
          {" · "}
          <a
            className="n-link"
            href={mapsLink(d)}
            target="_blank"
            rel="noreferrer"
          >
            Directions
          </a>
        </p>
      </header>
      <ProgressSteps request={r} events={events} />

      <div className="ir-layout">
        <div className="ir-main">
          <dl className="n-grid ir-facts">
            <div>
              <dt>{confirmed ? "Booked for" : "Asked for"}</dt>
              <dd>
                {whenLabel(r.starts_at, r.timezone)}
                <small>
                  {hoursBetween(r)} h · {zoneLabel(r.timezone)}
                </small>
              </dd>
            </div>
            <div>
              <dt>Fee</dt>
              <dd>
                {r.price != null
                  ? money(r.price, currency, true)
                  : "Not set yet"}
              </dd>
            </div>
            {proposal && (
              <div>
                <dt>Suggested</dt>
                <dd>
                  {whenLabel(proposal.starts_at, r.timezone)}
                  <small>
                    {money(proposal.price, currency, true)} · waiting for{" "}
                    {firstName}
                  </small>
                </dd>
              </div>
            )}
            {r.report_number && (
              <div>
                <dt>Report no.</dt>
                <dd>{r.report_number}</dd>
              </div>
            )}
          </dl>

          <section className="n-card ir-card" aria-labelledby="ir-client">
            <h2 id="ir-client">Client</h2>
            <p className="ir-client">
              <strong>{d.contactName || r.client_name}</strong>
              {d.clientRole && <span>{d.clientRole}</span>}
            </p>
            <div className="ir-contact">
              {contactPhone && (
                <a className="n-btn is-secondary" href={telLink(contactPhone)}>
                  <Phone size={18} aria-hidden="true" /> {contactPhone}
                </a>
              )}
              {contactPhone && (
                <a
                  className="n-btn is-secondary"
                  href={"sms:" + contactPhone.replace(/[^\d+]/g, "")}
                >
                  <MessageSquare size={18} aria-hidden="true" /> Text
                </a>
              )}
              {contactEmail && (
                <a
                  className="n-btn is-secondary"
                  href={"mailto:" + contactEmail}
                >
                  <Mail size={18} aria-hidden="true" /> {contactEmail}
                </a>
              )}
            </div>
            {guest && (
              <p className="n-muted ir-small">
                Booked without an account. NIDEL emails them every update; for
                anything else, call or email them directly.
              </p>
            )}
            {d.language && <p className="ir-small">Prefers {d.language}.</p>}
          </section>

          <section className="n-card ir-card" aria-labelledby="ir-scope">
            <h2 id="ir-scope">What to inspect</h2>
            <div className="n-chips">
              {selectedServices(d).map((s) => (
                <span className="ir-tag" key={s}>
                  {s}
                </span>
              ))}
            </div>
            <dl className="ir-dl">
              <div>
                <dt>Property</dt>
                <dd>
                  {d.propertyType || "Not given"}
                  {d.area
                    ? ` · ${Number(d.area).toLocaleString("en-US")} ${d.unit}`
                    : ""}
                </dd>
              </div>
              {d.deadline && (
                <div>
                  <dt>Deadline</dt>
                  <dd>{d.deadline}</dd>
                </div>
              )}
              {Number(d.budget) > 0 && (
                <div>
                  <dt>Budget</dt>
                  <dd>{money(Number(d.budget), currency)}</dd>
                </div>
              )}
            </dl>
            {d.notes && (
              <>
                <h3 className="n-label">Access & notes</h3>
                <p className="ir-notes">{d.notes}</p>
              </>
            )}
          </section>

          <section className="n-card ir-card" aria-labelledby="ir-files">
            <h2 id="ir-files">Files from the client</h2>
            <RequestSupportingData
              request={r}
              user={user}
              api={api}
              section="files"
              onActivity={() => setRevision((v) => v + 1)}
            />
          </section>

          {!guest && (
            // Clients who still have an account can ask and answer questions.
            <section className="n-card ir-card" aria-labelledby="ir-questions">
              <h2 id="ir-questions">Questions for the client</h2>
              <RequestSupportingData
                request={r}
                user={user}
                api={api}
                section="questions"
                onActivity={() => setRevision((v) => v + 1)}
              />
            </section>
          )}

          <section className="n-card ir-card" aria-labelledby="ir-activity">
            <h2 id="ir-activity">Activity</h2>
            {guest ? (
              <ol className="ir-timeline">
                {[...events].reverse().map((e) => (
                  <li key={e.id}>
                    <strong>
                      {e.actor_id === user.id
                        ? "You"
                        : e.actor_id === null || e.actor_id === r.client_id
                          ? r.client_name
                          : "NIDEL"}{" "}
                      {eventName(e.action)}
                    </strong>
                    {e.note && <span>{e.note}</span>}
                    <time dateTime={e.created_at}>
                      {whenLabel(e.created_at, r.timezone)}
                    </time>
                  </li>
                ))}
              </ol>
            ) : (
              <MessageThread
                key={r.id}
                events={events}
                request={r}
                userId={user.id}
                onSend={async (text) => {
                  const next = await api.act(r, "message", text);
                  onChange(next);
                  setRevision((v) => v + 1);
                }}
                busy={busy}
              />
            )}
          </section>
        </div>
        <aside className="ir-side">{panel}</aside>
      </div>

      {primary && !form && (
        <div className="n-actionbar ir-actionbar">
          <button className="n-btn" disabled={busy} onClick={primary.onClick}>
            <primary.icon size={18} aria-hidden="true" /> {primary.label}
          </button>
          {contactPhone && (
            <a
              className="n-btn is-secondary ir-call"
              href={telLink(contactPhone)}
              aria-label="Call the client"
            >
              <Phone size={18} aria-hidden="true" />
            </a>
          )}
          <a
            className="n-btn is-secondary ir-call"
            href={mapsLink(d)}
            target="_blank"
            rel="noreferrer"
            aria-label="Directions"
          >
            <Navigation size={18} aria-hidden="true" />
          </a>
        </div>
      )}

      {["upload", "replace-upload", "replace-upload-pro"].includes(dialog) && (
        <CustomReportDialog
          request={r}
          kind={dialog === "replace-upload-pro" ? "professional" : "basic"}
          replacing={
            dialog === "replace-upload-pro"
              ? Boolean(r.professional_report_path)
              : dialog === "replace-upload"
          }
          api={api}
          onDelivered={(next) => {
            onChange(next);
            setNotice(
              guest
                ? "Report sent. The client gets an email with a 7-day download link."
                : "Report delivered.",
            );
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "plan" && (
        <Suspense fallback={null}>
          <ReportPlanDialog
            request={r}
            user={user}
            reportApi={reportService}
            onClose={() => setDialog(null)}
            onStart={(mode) =>
              openPage(
                `/inspector/inspections/${r.id}/` +
                  (mode === "desk" ? "report" : "capture?mode=" + mode),
              )
            }
          />
        </Suspense>
      )}
      {["start", "report", "replace", "replace-pro"].includes(dialog) && (
        <InspectionStartDialog
          key={dialog}
          mode={dialog === "replace-pro" ? "replace" : dialog}
          kind={dialog === "replace-pro" ? "professional" : "basic"}
          request={r}
          onClose={() => setDialog(null)}
          onStart={async (checks) => {
            const next = await api.startInspection(r, checks);
            onChange(next);
            setDialog("report");
          }}
          onGenerate={() => {
            if (import.meta.env.DEV && location.pathname.startsWith("/dev/"))
              return openPage("/dev/report-builder");
            if (dialog === "replace-pro")
              return openPage(`/inspector/inspections/${r.id}/report`);
            if (isComputer())
              return openPage(`/inspector/inspections/${r.id}/report`);
            setDialog("plan");
          }}
          onUpload={() =>
            setDialog(
              dialog === "replace-pro"
                ? "replace-upload-pro"
                : dialog === "replace"
                  ? "replace-upload"
                  : "upload",
            )
          }
        />
      )}
    </div>
  );
}
