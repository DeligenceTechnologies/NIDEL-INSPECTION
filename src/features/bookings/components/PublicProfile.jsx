import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Share2,
  Star,
} from "lucide-react";
import { supabase } from "../../../lib/supabase.js";
import "../styles/public-profile.css";
import { uuid } from "../../../lib/uuid.js";
import { quietly } from "../../../lib/logger.js";
import { createReviewService } from "../../reviews/review-service.js";
import ReviewsSection from "../../reviews/ReviewsSection.jsx";
import { averageText, reviewsText } from "../../reviews/review-model.js";
import { zoneLabel } from "../../inspector-profile/inspector-model.js";
import PublicFrame from "./PublicFrame.jsx";
import ShowMore from "../../../components/ShowMore.jsx";
const unwrap = async (promise) => {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
};
// Public profile photos open through links that expire after five minutes.
const PHOTO_LINK_SECONDS = 5 * 60;
export const profileApi = {
  // Reviews and the average rating (supabase/07-inspector-reviews.sql).
  ...createReviewService(supabase),
  calendar: (id, start) =>
    unwrap(
      supabase.rpc("public_inspector_calendar", {
        inspector: id,
        first_day: start,
      }),
    ),
  photo: async (path) =>
    path
      ? (
          await unwrap(
            supabase.storage
              .from("inspector-photos")
              .createSignedUrl(path, PHOTO_LINK_SECONDS),
          )
        ).signedUrl
      : "",
  savePhoto: (path) =>
    unwrap(supabase.rpc("set_inspector_photo", { object_path: path })),
};
export function ProfileAvatar({ name = "Inspector", path, api = profileApi }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let live = true;
    setUrl("");
    if (path)
      api
        .photo(path)
        .then((u) => {
          if (live) setUrl(u);
        })
        .catch(quietly("loading the profile photo"));
    return () => {
      live = false;
    };
  }, [path, api]);
  return (
    <div className="ip-avatar">
      {url ? (
        <img src={url} alt={`${name}'s profile`} onError={() => setUrl("")} />
      ) : (
        name
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((x) => x[0])
          .join("")
      )}
    </div>
  );
}
export function PhotoSettings({ user }) {
  const [path, setPath] = useState(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    unwrap(
      supabase
        .from("inspector_listings")
        .select("photo_path")
        .eq("user_id", user.id)
        .maybeSingle(),
    )
      .then((r) => setPath(r?.photo_path || null))
      .catch(() =>
        setError(
          "Photo settings need the updated supabase/01-bookings.sql migration.",
        ),
      );
  }, [user.id]);
  async function upload(file) {
    if (!file) return;
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const ext = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
      }[file.type];
      if (!ext || !file.size || file.size > 5 * 1024 * 1024)
        throw Error("Choose a JPG, PNG or WebP image up to 5 MB.");
      const bitmap = await createImageBitmap(file);
      bitmap.close();
      const next = `${user.id}/${uuid()}.${ext}`;
      await unwrap(
        supabase.storage
          .from("inspector-photos")
          .upload(next, file, { contentType: file.type, upsert: false }),
      );
      await profileApi.savePhoto(next);
      setPath(next);
      setMessage("Profile photo saved. It appears on your published profile.");
    } catch (e) {
      setError(e.message || "Photo upload failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="bk-panel bk-root ip-photo-settings">
      <h2>Profile photo</h2>
      <div className="ip-photo-row">
        <ProfileAvatar name={user.name} path={path} />
        <div>
          <p>Help clients recognise you with a clear, professional headshot.</p>
          <p className="ip-muted">
            JPG, PNG or WebP · Up to 5 MB. Your published profile displays this
            photo. Existing image links expire within five minutes after removal
            or unpublishing. Without a photo, we show your initials.
          </p>
          <label className="ip-upload">
            {busy ? "Saving…" : "Upload profile photo"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              onChange={(e) => {
                upload(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {path && (
            <button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  await profileApi.savePhoto(null);
                  setPath(null);
                  setMessage("Photo removed. Your initials are now shown.");
                } catch (e) {
                  setError(e.message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Remove photo
            </button>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="bk-error">
          {error}
        </p>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
const key = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function AvailabilityCalendar({ id, timezone, api = profileApi }) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone || "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [month, setMonth] = useState(() => new Date(today + "T12:00:00")),
    [days, setDays] = useState([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [selected, setSelected] = useState(null);
  const start = key(new Date(month.getFullYear(), month.getMonth(), 1));
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    setDays([]);
    setSelected(null);
    api
      .calendar(id, start)
      .then((rows) => {
        if (live) setDays(rows || []);
      })
      .catch(() => {
        if (live)
          setError(
            "Live availability is unavailable. Please check again or ask for a time when booking.",
          );
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [id, start, api]);
  const count = new Date(
      month.getFullYear(),
      month.getMonth() + 1,
      0,
    ).getDate(),
    offset = (new Date(start + "T12:00:00").getDay() + 6) % 7;
  const captions = {
    available: "Open",
    limited: "Partly booked",
    booked: "Fully booked",
    unavailable: "Closed",
  };
  return (
    <section className="ip-card ip-calendar">
      <h2 className="ip-cal-title">Open days</h2>
      <p className="ip-muted">{zoneLabel(timezone || "America/Toronto")}.</p>
      <div className="ip-month">
        <button
          aria-label="Previous month"
          disabled={start.slice(0, 7) <= today.slice(0, 7)}
          onClick={() =>
            setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))
          }
        >
          <ChevronLeft size={18} />
        </button>
        <strong>
          {month.toLocaleDateString("en-US", {
            month: "long",
            year: "numeric",
          })}
        </strong>
        <button
          aria-label="Next month"
          disabled={new Date(start) > new Date(Date.now() + 300 * 86400000)}
          onClick={() =>
            setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))
          }
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="ip-calendar-grid">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
          <small key={d}>{d}</small>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={"blank" + i} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const date = key(
              new Date(month.getFullYear(), month.getMonth(), i + 1),
            ),
            row = days.find((d) => d.day === date),
            status = row?.status || "unknown";
          return (
            <button
              key={date}
              disabled={!row || loading}
              className={`ip-day ${status} ${selected?.day === date ? "selected" : ""}`}
              aria-label={`${date}: ${captions[status] || "Not available to view"}`}
              aria-pressed={selected?.day === date}
              onClick={() => setSelected(row)}
            >
              <span>{i + 1}</span>
              <i />
            </button>
          );
        })}
      </div>
      <div className="ip-legend">
        {Object.entries(captions).map(([s, label]) => (
          <span key={s}>
            <i className={s} />
            {label}
          </span>
        ))}
      </div>
      <p role="status" className="ip-calendar-note">
        {loading
          ? "Checking live availability…"
          : error ||
            (selected
              ? `${new Date(selected.day + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}: ${captions[selected.status]}`
              : "Tap a day to see if it's open.")}
      </p>
    </section>
  );
}
// What a service costs, as the inspector listed it.
export function priceLabel(price, currency = "CAD") {
  const base = Number(price?.base);
  const fmt = (n) =>
    new Intl.NumberFormat(currency === "USD" ? "en-US" : "en-CA", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(n);
  if (price?.mode === "fixed" && base > 0) return fmt(base);
  if (price?.mode === "area" && base > 0) return "From " + fmt(base);
  return "Quote";
}

// THE INSPECTOR'S BOOKING PAGE (/inspectors/<id>): who they are, what they
// inspect and charge, where they work, their reviews, and "Book an
// inspection" (no account needed).
export function ProfessionalProfile({
  record,
  api = profileApi,
  bookHref,
  onBook,
}) {
  const p = record.profile,
    currency = p.country === "US" ? "USD" : "CAD",
    [share, setShare] = useState(""),
    // { average, total, stars }; null while loading or when reviews are not set up.
    [rating, setRating] = useState(null);
  useEffect(() => {
    let live = true;
    setRating(null);
    api
      .reviewSummaries?.([record.id])
      .then((rows) => {
        if (live)
          setRating(
            rows?.find((x) => x.inspector_id === record.id) || {
              average: 0,
              total: 0,
              stars: [0, 0, 0, 0, 0],
            },
          );
      })
      .catch(quietly("loading the inspector's rating"));
    return () => {
      live = false;
    };
  }, [record.id, api]);
  const rated = rating?.total > 0;
  const first = p.name?.split(" ")[0] || "your inspector";
  useEffect(() => {
    const previous = document.title;
    document.title = `${p.name} · Book a home inspection | NIDEL Inspect`;
    return () => {
      document.title = previous;
    };
  }, [p.name]);
  // CLIENT-OFF: booking used to need a client account:
  // "/dashboard/client?inspector=" + encodeURIComponent(record.id)
  const booking =
    bookHref || "/inspectors/" + encodeURIComponent(record.id) + "/book";
  const accepting = p.availability === "accepting";
  const link = location.origin + "/inspectors/" + encodeURIComponent(record.id);
  async function shareProfile() {
    if (navigator.share) {
      try {
        await navigator.share({ title: p.name, url: link });
        return;
      } catch (e) {
        if (e?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      setShare("Link copied");
    } catch {
      setShare(link);
    }
  }
  const bookButton = (className = "n-btn") =>
    accepting ? (
      <a
        className={className}
        href={booking}
        onClick={
          onBook
            ? (e) => {
                e.preventDefault();
                onBook();
              }
            : undefined
        }
      >
        Book an inspection <ArrowRight size={18} aria-hidden="true" />
      </a>
    ) : (
      <p className="pp-paused">{first} isn't taking new requests right now.</p>
    );
  const areas = [...new Set([p.city, ...(p.serviceAreas || [])])].filter(
    Boolean,
  );
  return (
    <PublicFrame
      right={
        <button className="n-btn is-ghost is-small" onClick={shareProfile}>
          <Share2 size={17} aria-hidden="true" /> {share || "Share"}
        </button>
      }
    >
      <main className="pp">
        <header className="pp-card">
          <div className="pp-id">
            <ProfileAvatar name={p.name} path={p.photoPath} api={api} />
            <div className="pp-who">
              <h1>{p.name}</h1>
              <p className="pp-company">
                {p.company || "Independent home inspector"}
              </p>
              <p className="pp-where">
                <MapPin size={17} aria-hidden="true" />
                {p.city}, {p.province}
              </p>
              {rating && (
                <a href="#reviews" className="pp-rating">
                  {rated ? (
                    <>
                      <Star size={17} aria-hidden="true" />
                      <strong>{averageText(rating.average)}</strong>
                      <span>· {reviewsText(rating.total)}</span>
                    </>
                  ) : (
                    <span>No reviews yet</span>
                  )}
                </a>
              )}
            </div>
          </div>
          <dl className="n-grid pp-facts">
            <div>
              <dt>Status</dt>
              <dd className={accepting ? "is-open" : "is-paused"}>
                {accepting ? "Taking requests" : "Not taking requests"}
              </dd>
            </div>
            <div>
              <dt>Report in</dt>
              <dd>
                {p.turnaround
                  ? `${p.turnaround} business day${p.turnaround === "1" ? "" : "s"}`
                  : "Ask"}
              </dd>
            </div>
            <div>
              <dt>Experience</dt>
              <dd>{p.years ? `${p.years} years` : "Not listed"}</dd>
            </div>
            <div>
              <dt>Languages</dt>
              <dd>{(p.languages || []).join(", ") || "English"}</dd>
            </div>
          </dl>
          {(p.licenceStatus === "licensed" ||
            p.insuranceStatus === "insured") && (
            <p className="pp-creds">
              {p.licenceStatus === "licensed" && (
                <span className="pp-cred">
                  <Check size={15} aria-hidden="true" /> Licensed
                </span>
              )}
              {p.insuranceStatus === "insured" && (
                <span className="pp-cred">
                  <Check size={15} aria-hidden="true" /> Insured
                </span>
              )}
              <small>As stated by the inspector</small>
            </p>
          )}
          <div className="pp-cta">{bookButton("n-btn is-block")}</div>
        </header>

        <div className="pp-layout">
          <div className="pp-main">
            <section className="pp-section" aria-labelledby="pp-services">
              <h2 id="pp-services">Inspections & prices</h2>
              <ShowMore items={p.services || []} limit={5} noun="inspections">
                {(shown) => (
                  <ul className="pp-services">
                    {shown.map((s) => (
                      <li key={s}>
                        <span>
                          <strong>{s}</strong>
                          {p.experience?.[s] && (
                            <small>{p.experience[s]}</small>
                          )}
                        </span>
                        <b>{priceLabel(p.pricing?.[s], currency)}</b>
                      </li>
                    ))}
                  </ul>
                )}
              </ShowMore>
              <p className="n-muted pp-small">
                Prices in {currency}. {first} confirms the final fee for your
                property before the inspection.
              </p>
            </section>

            {p.bio && (
              <section className="pp-section" aria-labelledby="pp-about">
                <h2 id="pp-about">About {first}</h2>
                <p className="pp-bio">{p.bio}</p>
              </section>
            )}

            <section className="pp-section" aria-labelledby="pp-areas">
              <h2 id="pp-areas">Where & what</h2>
              <h3 className="n-label">Service areas</h3>
              <ShowMore items={areas} limit={8} noun="areas">
                {(shown) => (
                  <p className="pp-tags">
                    {shown.map((s) => (
                      <span key={s}>{s}</span>
                    ))}
                  </p>
                )}
              </ShowMore>
              <h3 className="n-label">Property types</h3>
              <ShowMore items={p.propertyTypes || []} limit={6} noun="types">
                {(shown) => (
                  <p className="pp-tags">
                    {shown.map((s) => (
                      <span key={s}>{s}</span>
                    ))}
                  </p>
                )}
              </ShowMore>
            </section>

            {rating && (
              <ReviewsSection
                inspectorId={record.id}
                name={p.name}
                summary={rating}
                api={api}
              />
            )}
            <p className="pp-disclosure">
              The inspector wrote this profile. NIDEL does not check licences or
              insurance.
            </p>
          </div>
          <aside className="pp-side">
            <section className="pp-section pp-book" aria-labelledby="pp-how">
              <h2 id="pp-how">How booking works</h2>
              <ol className="pp-steps">
                <li>
                  <b>1</b> Tell {first} what and where. No account needed.
                </li>
                <li>
                  <b>2</b> Pick a day and a start time.
                </li>
                <li>
                  <b>3</b> {first} confirms the time and fee by email.
                </li>
              </ol>
              {bookButton("n-btn is-block")}
            </section>
            <AvailabilityCalendar
              id={record.id}
              timezone={p.timezone}
              api={api}
            />
          </aside>
        </div>
      </main>
      {accepting && (
        <div className="n-actionbar is-bare pp-sticky">{bookButton()}</div>
      )}
    </PublicFrame>
  );
}
