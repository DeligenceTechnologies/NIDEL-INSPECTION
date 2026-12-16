// Calendar and availability use the inspector's time zone, not the visitor's.
export function dateKey(date = new Date(), timeZone = "America/Toronto") {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
export function calendarDays(year, month) {
  const first = new Date(Date.UTC(year, month, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const day = new Date(Date.UTC(year, month, i - offset + 1));
    return {
      key: day.toISOString().slice(0, 10),
      number: day.getUTCDate(),
      current: day.getUTCMonth() === month,
      weekday: [
        "Sunday",
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
      ][day.getUTCDay()],
    };
  });
}
export function availabilityOn(data, date) {
  const period = data.blockedDates.find((x) => x.from <= date && x.to >= date);
  if (period)
    return {
      label: "Time off",
      detail: period.reason || "Unavailable on this date",
      kind: "away",
    };
  if (data.availability !== "accepting")
    return {
      label: "Requests paused",
      detail: "Your profile is set to not accepting requests.",
      kind: "off",
    };
  const weekday = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ][new Date(date + "T12:00:00Z").getUTCDay()];
  const hours = data.schedule[weekday];
  return hours?.enabled
    ? {
        label: "Working day",
        detail: `${hours.start}–${hours.end}`,
        kind: "working",
      }
    : {
        label: "Day off",
        detail: "Outside your weekly working hours.",
        kind: "off",
      };
}
export function credentialReminders(data, today) {
  return [
    ["Licence", data.licenceStatus === "licensed", data.licenceExpiry],
    ["Insurance", data.insuranceStatus === "insured", data.insuranceExpiry],
  ].flatMap(([name, active, expiry]) => {
    if (!active || !expiry) return [];
    const days = Math.round(
      (Date.parse(expiry + "T12:00:00Z") - Date.parse(today + "T12:00:00Z")) /
        86400000,
    );
    return days <= 30
      ? [
          {
            name,
            expiry,
            expired: days < 0,
            message:
              days < 0
                ? `${name} expired on ${expiry}`
                : `${name} expires ${days === 0 ? "today" : `in ${days} days`}`,
          },
        ]
      : [];
  });
}

// "Alex Morgan" -> "AM".
export const initials = (name = "") =>
  String(name)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((x) => x[0])
    .slice(0, 2)
    .join("")
    .toUpperCase() || "N";

const DAY = 86400000;
const parts = (instant, timeZone) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(new Date(instant))
      .map((p) => [p.type, p.value]),
  );
const dayOf = (instant, timeZone) => {
  const p = parts(instant, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
};

// "Today · 10:00 AM", "Tomorrow · 2:30 PM", "Tue, Dec 16 · 9:00 AM"
// (in the inspection's time zone).
export function whenLabel(
  instant,
  timeZone = "America/Toronto",
  now = Date.now(),
) {
  if (!instant) return "";
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(instant));
  const day = dayOf(instant, timeZone);
  if (day === dayOf(now, timeZone)) return `Today · ${time}`;
  if (day === dayOf(now + DAY, timeZone)) return `Tomorrow · ${time}`;
  const date = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(day.slice(0, 4) !== dayOf(now, timeZone).slice(0, 4)
      ? { year: "numeric" }
      : {}),
  }).format(new Date(instant));
  return `${date} · ${time}`;
}

// Short date for progress steps and link expiry, e.g. "Dec 16".
export const shortDate = (instant, timeZone = "America/Toronto") =>
  instant
    ? new Intl.DateTimeFormat("en-US", {
        timeZone,
        month: "short",
        day: "numeric",
      }).format(new Date(instant))
    : "";

// The inspection to get ready for: the next confirmed (or started) one that
// has not ended more than 4 hours ago.
export function nextInspection(requests = [], now = Date.now()) {
  return (
    requests
      .filter(
        (r) =>
          ["confirmed", "in_progress"].includes(r.status) &&
          Date.parse(r.ends_at) > now - 4 * 3600000,
      )
      .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0] ||
    null
  );
}

// Confirmed and started inspections by day (YYYY-MM-DD in the inspector's
// time zone), for the calendar.
export function appointmentsByDay(requests = [], timeZone = "America/Toronto") {
  const out = {};
  for (const r of requests) {
    if (
      !["confirmed", "in_progress", "completed", "requested"].includes(r.status)
    )
      continue;
    (out[dayOf(r.starts_at, timeZone)] ||= []).push(r);
  }
  for (const k of Object.keys(out))
    out[k].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  return out;
}

// "Good morning", "Good afternoon" or "Good evening" in the inspector's zone.
export function greeting(now = Date.now(), timeZone = "America/Toronto") {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "numeric",
      hourCycle: "h23",
    }).format(new Date(now)),
  );
  return hour < 12
    ? "Good morning"
    : hour < 18
      ? "Good afternoon"
      : "Good evening";
}

// The public booking page of an inspector.
export const bookingLink = (id, origin = globalThis.location?.origin || "") =>
  `${origin}/inspectors/${id}`;

// Map and phone links for the request page and the next-inspection card.
export const mapsLink = (d = {}) =>
  "https://www.google.com/maps/search/?api=1&query=" +
  encodeURIComponent(
    [d.address, d.city, d.province, d.postal].filter(Boolean).join(", "),
  );
export const telLink = (phone = "") =>
  "tel:" + String(phone).replace(/[^\d+]/g, "");
