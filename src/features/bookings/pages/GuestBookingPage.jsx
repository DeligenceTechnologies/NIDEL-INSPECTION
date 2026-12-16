/*
BOOKING FORM (/inspectors/<id>/book): anyone can request an inspection from
this inspector, without an account, in four short steps:
  1. What & where   2. When   3. Your details (and files)   4. Review & send
Each step has its own address (?step=2…), so the phone's Back button goes back
one step. What has been typed is kept in this browser tab until it is sent.
After sending, the first progress step is ticked and the client gets an email with a
private link to follow the request (/r/<token>).
Saved by create_guest_inspection_request (supabase/08-inspector-only.sql).
*/
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  FileText,
  FlaskConical,
  Paperclip,
  X,
} from "lucide-react";
import PublicFrame from "../components/PublicFrame.jsx";
import ProgressSteps from "../components/ProgressSteps.jsx";
import ShowMore from "../../../components/ShowMore.jsx";
import {
  ProfileAvatar,
  priceLabel,
  profileApi,
} from "../components/PublicProfile.jsx";
import {
  BOOKING_STEPS,
  CLIENT_ROLES,
  guestRequestErrors,
  newGuestRequest,
  requestTimes,
} from "../model/booking-model.js";
import { validateSupportingFile } from "../model/supporting-files.js";
import { bookingError } from "../services/booking-service.js";
import { service } from "../services/api.js";
import {
  COUNTRIES,
  countryOf,
  normalizePostal,
  regionsFor,
  zoneLabel,
} from "../../inspector-profile/inspector-model.js";
import { whenLabel } from "../../inspector-workspace/workspace-model.js";
import { uuid } from "../../../lib/uuid.js";
import { showTestTools } from "../../../lib/local-dev.js";

// "Fill sample data" shows only on this computer (localhost), for every guest;
// on the live site it never appears and its data is never downloaded.
const testTools = showTestTools();

const draftKey = (id) => "nidel.booking." + id;
const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
function readDraft(id) {
  try {
    return JSON.parse(sessionStorage.getItem(draftKey(id)) || "null");
  } catch {
    return null;
  }
}
function saveDraft(id, value) {
  try {
    sessionStorage.setItem(draftKey(id), JSON.stringify(value));
  } catch {
    // Private mode: nothing is kept between visits.
  }
}
const stepFromUrl = () =>
  Math.min(
    4,
    Math.max(1, Number(new URLSearchParams(location.search).get("step")) || 1),
  );

// Start times on one day: every half hour while the visit fits the working hours.
function startTimes(hours, duration) {
  if (!hours?.enabled) return [];
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const out = [];
  for (
    let m = toMin(hours.start);
    m + duration * 60 <= toMin(hours.end);
    m += 60
  )
    out.push(
      String(Math.floor(m / 60)).padStart(2, "0") +
        ":" +
        String(m % 60).padStart(2, "0"),
    );
  return out;
}
const clock = (t) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

function Field({ label, name, error, hint, children }) {
  const errorId = name + "-error";
  return (
    <label className={"n-field" + (error ? " has-error" : "")}>
      <span>{label}</span>
      {React.cloneElement(children, {
        name,
        id: name,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": error ? errorId : undefined,
      })}
      {hint && !error && <small>{hint}</small>}
      {error && (
        <span className="n-error" id={errorId}>
          <CircleAlert size={16} aria-hidden="true" /> {error}
        </span>
      )}
    </label>
  );
}

// Open days for one month, from public_inspector_calendar.
function DayPicker({ id, api, timezone, value, onPick }) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [month, setMonth] = useState((value || today).slice(0, 7));
  const [days, setDays] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setDays(null);
    setFailed(false);
    api
      .calendar(id, month + "-01")
      .then((rows) => live && setDays(rows || []))
      .catch(() => {
        if (!live) return;
        setFailed(true);
        setDays([]);
      });
    return () => {
      live = false;
    };
  }, [id, month, api]);
  const [y, m] = month.split("-").map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const move = (delta) => {
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonth(d.toISOString().slice(0, 7));
  };
  return (
    <div className="gb-group">
      <div className="gb-month">
        <button
          type="button"
          className="n-icon-btn"
          aria-label="Previous month"
          disabled={month <= today.slice(0, 7)}
          onClick={() => move(-1)}
        >
          <ChevronLeft size={20} />
        </button>
        <strong aria-live="polite">
          {new Intl.DateTimeFormat("en-US", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          }).format(new Date(Date.UTC(y, m - 1, 1)))}
        </strong>
        <button
          type="button"
          className="n-icon-btn"
          aria-label="Next month"
          onClick={() => move(1)}
        >
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="gb-days" role="group" aria-label="Choose a day">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <small key={d} aria-hidden="true">
            {d}
          </small>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={"b" + i} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, "0")}`;
          const row = days?.find((x) => x.day === date);
          // Without live availability, any future day can be asked for.
          const status = failed
            ? date > today
              ? "available"
              : "unavailable"
            : row?.status || "unavailable";
          const open = ["available", "limited"].includes(status);
          return (
            <button
              type="button"
              key={date}
              disabled={!open || days === null}
              className={(open ? "is-open " : "") + "is-" + status}
              aria-pressed={value === date}
              aria-label={`${new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })}${open ? (status === "limited" ? ", partly booked" : ", open") : ", not available"}`}
              onClick={() => onPick(date)}
            >
              <span>{i + 1}</span>
              {open && <i aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <p className="gb-fine">
        {days === null
          ? "Checking open days…"
          : failed
            ? "Live availability didn't load. Pick a day; the inspector will confirm."
            : "Dots show days with openings."}
      </p>
    </div>
  );
}

export default function GuestBookingPage({
  id,
  navigate,
  api = service,
  photos = profileApi,
  record: given = null,
}) {
  const [record, setRecord] = useState(given),
    [loadError, setLoadError] = useState(""),
    [d, setD] = useState(null),
    [step, setStep] = useState(stepFromUrl),
    [errors, setErrors] = useState({}),
    [files, setFiles] = useState([]),
    [fileError, setFileError] = useState(""),
    [busy, setBusy] = useState(false),
    [sendError, setSendError] = useState(""),
    [sent, setSent] = useState(null),
    [uploads, setUploads] = useState({}),
    [filling, setFilling] = useState(""),
    [sampleNote, setSampleNote] = useState("");
  const requestId = useRef(null);
  const panel = useRef(null);

  // The inspector's public profile.
  useEffect(() => {
    if (given) return;
    let live = true;
    api
      .directory(id)
      .then((rows) => {
        if (!live) return;
        if (rows?.[0]) setRecord(rows[0]);
        else setLoadError("This booking page isn't available.");
      })
      .catch((e) => live && setLoadError(bookingError(e)));
    return () => {
      live = false;
    };
  }, [id, api, given]);
  const p = record?.profile;
  // Start a new request, or continue the one typed in this tab.
  useEffect(() => {
    if (!p || d) return;
    const draft = readDraft(id);
    requestId.current = draft?.requestId || uuid();
    setD({
      ...newGuestRequest(p),
      ...(draft?.details || {}),
      timezone: p.timezone || "America/Toronto",
    });
  }, [p, d, id]);
  useEffect(() => {
    if (d && !sent) saveDraft(id, { requestId: requestId.current, details: d });
  }, [d, id, sent]);
  // Back/Forward moves between steps.
  useEffect(() => {
    const pop = () => setStep(stepFromUrl());
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    if (p)
      document.title = `Book ${p.name} · Step ${step} of 4 | NIDEL Inspect`;
  }, [p, step]);

  const first = p?.name?.split(" ")[0] || "The inspector";
  const country = countryOf(d?.country);
  const currency = p?.country === "US" ? "USD" : "CAD";
  const weekday = d?.date
    ? WEEKDAYS[new Date(d.date + "T12:00:00Z").getUTCDay()]
    : "";
  const times = useMemo(
    () =>
      d?.date
        ? startTimes(p?.schedule?.[weekday], Number(d.duration) || 3)
        : [],
    [d?.date, d?.duration, p, weekday],
  );

  function set(key, value) {
    setD((x) => ({ ...x, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  }
  function goTo(n) {
    setSendError("");
    history.pushState({}, "", `${location.pathname}?step=${n}`);
    setStep(n);
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0 });
      panel.current?.querySelector("h1")?.focus();
    });
  }
  function next() {
    const e = guestRequestErrors(d, step - 1);
    setErrors(e);
    const firstBad = Object.keys(e)[0];
    if (firstBad) {
      requestAnimationFrame(() => {
        const el =
          document.getElementById(firstBad) ||
          document.querySelector(`[data-field="${firstBad}"]`);
        el?.focus?.();
        el?.scrollIntoView?.({ block: "center" });
      });
      return;
    }
    goTo(step + 1);
  }
  async function addFiles(list) {
    setFileError("");
    const added = [];
    for (const file of list) {
      if (files.length + added.length >= 20) {
        setFileError("You can add up to 20 files.");
        break;
      }
      try {
        await validateSupportingFile(file);
        added.push({
          id: uuid(),
          file,
          label: file.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 120),
        });
      } catch (err) {
        setFileError(`${file.name}: ${err.message}`);
      }
    }
    setFiles((f) => [...f, ...added]);
  }
  // Localhost only: every step filled in with a believable client, address, time,
  // notes and real listing photos, to practise the booking without typing.
  async function fillSample() {
    if (!testTools || filling) return;
    setFilling("Filling the form…");
    setSampleNote("");
    try {
      const [{ sampleDetails, sampleDay }, { listingPhotos }] =
        await Promise.all([
          import("../dev/sample-booking.js"),
          import("../../inspection-report/dev/test-data.js"),
        ]);
      const details = sampleDetails(p, d);
      const date = await sampleDay({
        api,
        id,
        timezone: d.timezone,
        schedule: p.schedule,
        weekdays: WEEKDAYS,
      });
      const day = WEEKDAYS[new Date(date + "T12:00:00Z").getUTCDay()];
      const time =
        startTimes(p.schedule?.[day], Number(d.duration) || 3)[0] || "10:00";
      const deadline = new Date(date + "T12:00:00Z");
      deadline.setUTCDate(deadline.getUTCDate() + 7);
      setD((x) => ({
        ...x,
        ...details,
        date,
        time,
        deadline: deadline.toISOString().slice(0, 10),
      }));
      setErrors({});
      setFilling("Adding listing photos…");
      const photos = await listingPhotos(4);
      setFiles(
        photos.map((ph) => ({ id: uuid(), file: ph.file, label: ph.caption })),
      );
      setFileError("");
      const drawn = photos.filter((ph) => !ph.real).length;
      setSampleNote(
        `Sample data added to all 4 steps, with ${photos.length} photos` +
          (drawn ? ` (${drawn} drawn; real photos didn't download)` : "") +
          ". Change anything you like, then go through the steps and send.",
      );
    } catch (e) {
      setSampleNote("Couldn't add sample data: " + (e?.message || e));
    } finally {
      setFilling("");
    }
  }
  async function send() {
    for (let s = 0; s < 3; s++) {
      const e = guestRequestErrors(d, s);
      if (Object.keys(e).length) {
        setErrors(e);
        goTo(s + 1);
        return;
      }
    }
    setBusy(true);
    setSendError("");
    try {
      const { starts, ends } = requestTimes(d);
      const details = {
        ...d,
        postal: normalizePostal(d.postal, d.country),
        email: d.email.trim(),
        contactName: d.contactName.trim(),
      };
      const result = await api.guestCreate(
        requestId.current,
        id,
        details,
        starts,
        ends,
      );
      // Files go up one by one; a failed file doesn't undo the request.
      if (result.uploadToken)
        for (const entry of files) {
          setUploads((u) => ({ ...u, [entry.id]: "sending" }));
          try {
            await api.guestUpload(result.id, result.uploadToken, entry);
            setUploads((u) => ({ ...u, [entry.id]: "done" }));
          } catch {
            setUploads((u) => ({ ...u, [entry.id]: "failed" }));
          }
        }
      try {
        sessionStorage.removeItem(draftKey(id));
      } catch {
        // Nothing kept.
      }
      setSent({ ...result, starts });
      window.scrollTo({ top: 0 });
    } catch (e) {
      setSendError(bookingError(e));
    } finally {
      setBusy(false);
    }
  }

  if (loadError)
    return (
      <PublicFrame>
        <main className="gb">
          <div className="n-empty">
            <h3>{loadError}</h3>
            <p>
              Check the link the inspector sent you, or contact them directly.
            </p>
          </div>
        </main>
      </PublicFrame>
    );
  if (!p || !d)
    return (
      <PublicFrame footer={false}>
        <main className="gb" role="status" aria-label="Loading">
          <span className="n-skeleton" style={{ height: 52 }} />
          <span className="n-skeleton" style={{ height: 320 }} />
        </main>
      </PublicFrame>
    );
  if (p.availability !== "accepting" && !sent)
    return (
      <PublicFrame>
        <main className="gb">
          <div className="n-empty">
            <h3>{first} isn't taking new requests right now</h3>
            <p>Please contact them directly, or try again later.</p>
            <a className="n-btn is-secondary" href={`/inspectors/${id}`}>
              Back to {first}'s page
            </a>
          </div>
        </main>
      </PublicFrame>
    );

  if (sent) {
    const failedFiles = files.filter((f) => uploads[f.id] === "failed");
    return (
      <PublicFrame>
        <main className="gr">
          <header className="gr-head">
            <h1 tabIndex={-1}>Request sent to {first}</h1>
            <p>
              We emailed a copy to <strong>{d.email}</strong>. {first} will
              confirm the time and the fee by email, usually within a day.
            </p>
          </header>
          <ProgressSteps
            request={{
              status: "requested",
              created_at: new Date().toISOString(),
              timezone: d.timezone,
            }}
            landing="requested"
          />
          {failedFiles.length > 0 && (
            <p className="n-alert" role="alert">
              <CircleAlert size={18} aria-hidden="true" />
              {failedFiles.length === 1
                ? "1 file"
                : `${failedFiles.length} files`}{" "}
              didn't upload. Email {failedFiles.length === 1 ? "it" : "them"} to{" "}
              {first} instead.
            </p>
          )}
          <section className="gr-section">
            <h2>What you asked for</h2>
            <dl className="n-grid">
              <div>
                <dt>When</dt>
                <dd>{whenLabel(sent.starts, d.timezone)}</dd>
              </div>
              <div>
                <dt>Where</dt>
                <dd>
                  {d.address}, {d.city}
                </dd>
              </div>
              <div>
                <dt>Inspection</dt>
                <dd>{d.services.join(" + ")}</dd>
              </div>
            </dl>
            <p className="gb-fine">
              Nothing is booked until {first} confirms. No payment is taken
              here; you arrange it with {first}.
            </p>
          </section>
          {sent.token && (
            <a
              className="n-btn is-block"
              href={"/r/" + sent.token}
              onClick={(e) => {
                if (!navigate) return;
                e.preventDefault();
                navigate("/r/" + sent.token);
              }}
            >
              Follow your request <ArrowRight size={18} aria-hidden="true" />
            </a>
          )}
        </main>
      </PublicFrame>
    );
  }

  const regionLabel = country.region;
  const regions = regionsFor(d.country);
  const services = p.services || [];

  let body;
  if (step === 1)
    body = (
      <>
        <fieldset className="gb-group" data-field="services" tabIndex={-1}>
          <legend>Which inspection?</legend>
          <ShowMore
            items={services}
            limit={5}
            keep={(s) => d.services.includes(s)}
            noun="inspections"
          >
            {(shown) => (
              <div className="gb-services">
                {shown.map((s) => {
                  const on = d.services.includes(s);
                  return (
                    <button
                      type="button"
                      key={s}
                      className="gb-service"
                      aria-pressed={on}
                      onClick={() =>
                        set(
                          "services",
                          on
                            ? d.services.filter((x) => x !== s)
                            : [...d.services, s],
                        )
                      }
                    >
                      <span className="gb-box" aria-hidden="true">
                        {on && <Check size={16} strokeWidth={3} />}
                      </span>
                      <span>{s}</span>
                      <b>{priceLabel(p.pricing?.[s], currency)}</b>
                    </button>
                  );
                })}
              </div>
            )}
          </ShowMore>
          {errors.services && (
            <span className="n-error">
              <CircleAlert size={16} aria-hidden="true" /> {errors.services}
            </span>
          )}
        </fieldset>
        <Field
          label="Type of property"
          name="propertyType"
          error={errors.propertyType}
        >
          <select
            value={d.propertyType}
            onChange={(e) => set("propertyType", e.target.value)}
          >
            <option value="">Choose…</option>
            {(p.propertyTypes || []).map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <fieldset className="gb-group">
          <legend>Where is the property?</legend>
          <div className="n-chips" role="group" aria-label="Country">
            {COUNTRIES.map((c) => (
              <button
                type="button"
                key={c.code}
                className="n-chip"
                aria-pressed={d.country === c.code}
                onClick={() => {
                  if (d.country === c.code) return;
                  setD((x) => ({
                    ...x,
                    country: c.code,
                    province: "",
                    postal: "",
                  }));
                }}
              >
                {c.name}
              </button>
            ))}
          </div>
          <Field label="Street address" name="address" error={errors.address}>
            <input
              autoComplete="street-address"
              value={d.address}
              maxLength={200}
              onChange={(e) => set("address", e.target.value)}
            />
          </Field>
          <Field label="City" name="city" error={errors.city}>
            <input
              autoComplete="address-level2"
              value={d.city}
              maxLength={80}
              onChange={(e) => set("city", e.target.value)}
            />
          </Field>
          <div className="gb-two">
            <Field
              label={d.country === "US" ? "State" : "Province"}
              name="province"
              error={errors.province}
            >
              <select
                autoComplete="address-level1"
                value={d.province}
                onChange={(e) => set("province", e.target.value)}
              >
                <option value="">{regionLabel}…</option>
                {regions.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </Field>
            <Field label={country.postal} name="postal" error={errors.postal}>
              <input
                autoComplete="postal-code"
                inputMode={d.country === "US" ? "numeric" : "text"}
                autoCapitalize="characters"
                placeholder={country.postalHint}
                value={d.postal}
                maxLength={10}
                onChange={(e) => set("postal", e.target.value)}
                onBlur={(e) =>
                  set("postal", normalizePostal(e.target.value, d.country))
                }
              />
            </Field>
          </div>
        </fieldset>
        <details className="gb-more" open={!!(d.area || d.deadline)}>
          <summary>Size and deadline (optional)</summary>
          <div className="gb-two">
            <Field label={`Size (${d.unit})`} name="area" error={errors.area}>
              <input
                inputMode="numeric"
                value={d.area}
                onChange={(e) =>
                  set("area", e.target.value.replace(/[^\d.]/g, ""))
                }
              />
            </Field>
            <Field
              label="Must be done by"
              name="deadline"
              hint="For conditional offers"
            >
              <input
                type="date"
                value={d.deadline}
                onChange={(e) => set("deadline", e.target.value)}
              />
            </Field>
          </div>
        </details>
      </>
    );
  else if (step === 2)
    body = (
      <>
        <p className="gb-fine">
          Times are {zoneLabel(d.timezone)}, {first}'s time zone. A visit takes
          about {d.duration} hours.
        </p>
        <div data-field="date" tabIndex={-1}>
          <DayPicker
            id={id}
            api={api}
            timezone={d.timezone}
            value={d.date}
            onPick={(date) => {
              set("date", date);
              setErrors({});
            }}
          />
          {errors.date && (
            <span className="n-error">
              <CircleAlert size={16} aria-hidden="true" /> {errors.date}
            </span>
          )}
        </div>
        {d.date && (
          <fieldset className="gb-group" data-field="time" tabIndex={-1}>
            <legend>
              Start time on{" "}
              {new Date(d.date + "T12:00:00Z").toLocaleDateString("en-US", {
                weekday: "long",
                month: "long",
                day: "numeric",
                timeZone: "UTC",
              })}
            </legend>
            {times.length ? (
              <div className="gb-times">
                {times.map((t) => (
                  <button
                    type="button"
                    key={t}
                    className="n-chip"
                    aria-pressed={d.time === t}
                    onClick={() => set("time", t)}
                  >
                    {clock(t)}
                  </button>
                ))}
              </div>
            ) : (
              <p className="gb-fine">Choose a time that suits you.</p>
            )}
            <details
              className="gb-more"
              open={!times.length || (d.time && !times.includes(d.time))}
            >
              <summary>Another time</summary>
              <div>
                <Field label="Start time" name="time">
                  <input
                    type="time"
                    step={900}
                    value={d.time}
                    onChange={(e) => set("time", e.target.value)}
                  />
                </Field>
              </div>
            </details>
            {errors.time && (
              <span className="n-error">
                <CircleAlert size={16} aria-hidden="true" /> {errors.time}
              </span>
            )}
          </fieldset>
        )}
      </>
    );
  else if (step === 3)
    body = (
      <>
        <Field label="Your name" name="contactName" error={errors.contactName}>
          <input
            autoComplete="name"
            value={d.contactName}
            maxLength={120}
            onChange={(e) => set("contactName", e.target.value)}
          />
        </Field>
        <Field
          label="Email"
          name="email"
          error={errors.email}
          hint="Updates and your report link come here."
        >
          <input
            type="email"
            autoComplete="email"
            inputMode="email"
            value={d.email}
            maxLength={254}
            onChange={(e) => set("email", e.target.value)}
          />
        </Field>
        <Field label="Phone" name="phone" error={errors.phone}>
          <input
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            value={d.phone}
            maxLength={30}
            onChange={(e) => set("phone", e.target.value)}
          />
        </Field>
        <fieldset className="gb-group">
          <legend>You are the… (optional)</legend>
          <div className="n-chips">
            {CLIENT_ROLES.map((r) => (
              <button
                type="button"
                key={r}
                className="n-chip"
                aria-pressed={d.clientRole === r}
                onClick={() => set("clientRole", d.clientRole === r ? "" : r)}
              >
                {r}
              </button>
            ))}
          </div>
        </fieldset>
        <Field
          label="Access and notes (optional)"
          name="notes"
          hint="Lockbox code, parking, pets, who will be there…"
        >
          <textarea
            value={d.notes}
            maxLength={2000}
            onChange={(e) => set("notes", e.target.value)}
          />
        </Field>
        <fieldset className="gb-group">
          <legend>Files (optional)</legend>
          <p className="gb-fine">
            Listing, seller's disclosure, floor plan or an old inspection. PDF
            or photos, up to 10 MB each.
          </p>
          {files.map((f) => (
            <div className="gb-file" key={f.id}>
              <FileText size={20} aria-hidden="true" />
              <span>
                <input
                  aria-label={`Name for ${f.file.name}`}
                  value={f.label}
                  maxLength={120}
                  onChange={(e) =>
                    setFiles((list) =>
                      list.map((x) =>
                        x.id === f.id ? { ...x, label: e.target.value } : x,
                      ),
                    )
                  }
                />
                <small>
                  {f.file.name} · {Math.max(1, Math.round(f.file.size / 1024))}{" "}
                  KB
                </small>
              </span>
              <button
                type="button"
                className="n-icon-btn"
                aria-label={`Remove ${f.file.name}`}
                onClick={() =>
                  setFiles((list) => list.filter((x) => x.id !== f.id))
                }
              >
                <X size={18} />
              </button>
            </div>
          ))}
          <label className="n-btn is-secondary gb-add">
            <Paperclip size={18} aria-hidden="true" /> Add files
            <input
              type="file"
              multiple
              accept="application/pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => {
                addFiles([...(e.target.files || [])]);
                e.target.value = "";
              }}
            />
          </label>
          {fileError && (
            <span className="n-error" role="alert">
              <CircleAlert size={16} aria-hidden="true" /> {fileError}
            </span>
          )}
        </fieldset>
      </>
    );
  else {
    let when = "";
    try {
      when = whenLabel(requestTimes(d).starts, d.timezone);
    } catch {
      when = "Choose a time";
    }
    const edit = (n, label) => (
      <button
        type="button"
        className="n-btn is-ghost is-small"
        onClick={() => goTo(n)}
        aria-label={"Change " + label}
      >
        Change
      </button>
    );
    body = (
      <div className="gb-review">
        <section>
          <header>
            <h2 className="n-label">What & where</h2>
            {edit(1, "what and where")}
          </header>
          <p>
            <strong>{d.services.join(" + ")}</strong>
          </p>
          <p>
            {d.propertyType}
            {d.area ? ` · ${d.area} ${d.unit}` : ""}
          </p>
          <p>
            {d.address}, {d.city}, {d.province}{" "}
            {normalizePostal(d.postal, d.country)}
          </p>
          {d.deadline && <p>Done by {d.deadline}</p>}
        </section>
        <section>
          <header>
            <h2 className="n-label">When</h2>
            {edit(2, "when")}
          </header>
          <p>
            <strong>{when}</strong> · {zoneLabel(d.timezone)}
          </p>
        </section>
        <section>
          <header>
            <h2 className="n-label">You</h2>
            {edit(3, "your details")}
          </header>
          <p>
            {d.contactName}
            {d.clientRole ? ` · ${d.clientRole}` : ""}
          </p>
          <p>
            {d.email} · {d.phone}
          </p>
          {d.notes && <p className="n-muted">{d.notes}</p>}
          {files.length > 0 && (
            <p className="n-muted">
              {files.length === 1 ? "1 file" : `${files.length} files`} attached
            </p>
          )}
        </section>
        <p className="gb-fine">
          This sends a request, not a booking. {first} confirms the time and the
          fee by email. No payment is taken here.
        </p>
        {sendError && (
          <p className="n-alert" role="alert">
            <CircleAlert size={18} aria-hidden="true" /> {sendError}
          </p>
        )}
      </div>
    );
  }

  return (
    <PublicFrame footer={false}>
      <main className="gb">
        <a
          className="gb-who"
          href={`/inspectors/${id}`}
          style={{ textDecoration: "none", color: "inherit" }}
        >
          <ProfileAvatar name={p.name} path={p.photoPath} api={photos} />
          <p>
            Booking with
            <strong>{p.name}</strong>
          </p>
        </a>
        {testTools && (
          <div className="gb-dev-fill">
            <button
              type="button"
              className="n-btn is-secondary is-small"
              onClick={fillSample}
              disabled={Boolean(filling)}
              title="Only on localhost: fills every step with a sample client, address, time, notes and real listing photos."
            >
              <FlaskConical size={16} aria-hidden="true" />{" "}
              {filling || "Fill sample data"}
            </button>
            {sampleNote && (
              <p className="gb-fine" role="status">
                {sampleNote}
              </p>
            )}
          </div>
        )}
        <div className="gb-progress">
          <p>
            Step {step} of 4 <span>· {BOOKING_STEPS[step - 1]}</span>
          </p>
          <ol className="gb-steps" aria-hidden="true">
            {BOOKING_STEPS.map((s, i) => (
              <li
                key={s}
                className={
                  i + 1 < step ? "is-done" : i + 1 === step ? "is-current" : ""
                }
              />
            ))}
          </ol>
        </div>
        <form
          className="gb-panel"
          ref={panel}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (step < 4) next();
            else send();
          }}
        >
          <h1 tabIndex={-1}>
            {
              [
                "What should be inspected?",
                "When would you like it?",
                "How can " + first + " reach you?",
                "Check and send",
              ][step - 1]
            }
          </h1>
          {body}
          <div className="n-actionbar is-bare gb-nav">
            {step > 1 && (
              <button
                type="button"
                className="n-btn is-secondary"
                onClick={() => goTo(step - 1)}
              >
                <ArrowLeft size={18} aria-hidden="true" /> Back
              </button>
            )}
            <button
              className={"n-btn" + (busy ? " is-busy" : "")}
              disabled={busy}
            >
              {step < 4 ? (
                <>
                  Continue <ArrowRight size={18} aria-hidden="true" />
                </>
              ) : busy ? (
                "Sending…"
              ) : (
                "Send request"
              )}
            </button>
          </div>
        </form>
      </main>
    </PublicFrame>
  );
}
