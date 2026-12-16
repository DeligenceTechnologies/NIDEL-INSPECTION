import {
  EXPERIENCE,
  PROPERTY_TYPES,
  regionsFor,
  SERVICE_GROUPS,
  validPostal,
  ZONES,
  zoneForRegion,
} from "../../inspector-profile/inspector-model.js";
export const STATUS = {
  requested: "Awaiting inspector",
  proposed: "Proposal to review",
  confirmed: "Confirmed",
  in_progress: "In progress",
  completed: "Report ready",
  declined: "Declined",
  cancelled: "Cancelled",
};
export const selectedServices = (r) =>
  Array.isArray(r.services)
    ? [...new Set(r.services)]
    : r.service
      ? [r.service]
      : [];
export const serviceSummary = (r) => selectedServices(r).join(" + ");
export const SERVICES = Object.values(SERVICE_GROUPS).flat();
// "$450.00" for CAD (the original format); other currencies add their code:
// money(450, "USD") -> "$450.00 USD". withCode adds "CAD" too.
export const money = (
  value,
  currency = "CAD",
  withCode = currency !== "CAD",
) =>
  value === null || value === undefined || value === ""
    ? "Quote required"
    : new Intl.NumberFormat(currency === "USD" ? "en-US" : "en-CA", {
        style: "currency",
        currency,
      }).format(value) + (withCode ? " " + currency : "");
// A request sent from the booking page by someone without an account
// (supabase/08-inspector-only.sql). The inspector confirms it directly and
// the client hears back by email.
export const isGuest = (r) => !!r && !r.client_id;
export function timeParts(instant, zone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(instant));
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    time: `${p.hour}:${p.minute}`,
  };
}
// Convert an entered wall-clock time into an instant, then reject DST gaps by roundtrip.
export function zonedInstant(date, time, zone) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^\d{2}:\d{2}$/.test(time) ||
    !ZONES.includes(zone)
  )
    throw Error("Choose a date, time and time zone.");
  const target = Date.parse(`${date}T${time}:00Z`);
  if (!Number.isFinite(target)) throw Error("Invalid date or time.");
  let value = target;
  for (let i = 0; i < 4; i++) {
    const p = timeParts(value, zone);
    const diff = target - Date.parse(`${p.date}T${p.time}:00Z`);
    if (!diff) break;
    value += diff;
  }
  const p = timeParts(value, zone);
  if (p.date !== date || p.time !== time)
    throw Error(
      "This local time does not exist because of a clock change. Choose another time.",
    );
  return new Date(value).toISOString();
}
export function formatTime(instant, zone) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(instant));
}
export function requestTimes(d) {
  const starts = zonedInstant(d.date, d.time, d.timezone);
  return {
    starts,
    ends: new Date(
      Date.parse(starts) + Number(d.duration) * 3600000,
    ).toISOString(),
  };
}
export function newRequest(user = {}) {
  return {
    address: "",
    city: "",
    province: "Ontario",
    postal: "",
    propertyType: "Detached home",
    service: "Pre-purchase home inspection",
    area: "",
    unit: "sq ft",
    date: "",
    time: "09:00",
    duration: "3",
    timezone: "America/Toronto",
    deadline: "",
    budget: "",
    language: "",
    contactName: user.name || "",
    phone: "",
    notes: "",
  };
}
// Reuse the client's details, with the appointment's saved time and no old booking ID.
export function rebookingDetails(request, user = {}) {
  return {
    ...newRequest(user),
    ...structuredClone(request.details),
    services: selectedServices(request.details),
    ...timeParts(request.starts_at, request.timezone),
    timezone: request.timezone,
    duration: String(
      (Date.parse(request.ends_at) - Date.parse(request.starts_at)) / 3600000,
    ),
  };
}
export function validateRequest(d, now = Date.now()) {
  const errors = [];
  if (d.address.trim().length < 5)
    errors.push("Enter the property street address.");
  if (
    d.city.trim().length < 2 ||
    !regionsFor(d.country || "CA").includes(d.province) ||
    !validPostal(d.postal, d.country || "CA")
  )
    errors.push(
      d.country === "US"
        ? "Enter the city, state and ZIP code."
        : "Enter the city, province and Canadian postal code.",
    );
  if (
    !PROPERTY_TYPES.includes(d.propertyType) ||
    !selectedServices(d).length ||
    !selectedServices(d).every((s) => SERVICES.includes(s))
  )
    errors.push("Choose a property type and inspection service.");
  if (
    d.contactName.trim().length < 2 ||
    !/^\d{10,15}$/.test(d.phone.replace(/\D/g, ""))
  )
    errors.push("Enter a contact name and valid phone number.");
  if (!(Number(d.duration) >= 0.5 && Number(d.duration) <= 12))
    errors.push("Allow between 30 minutes and 12 hours for the appointment.");
  if (d.area && (!Number.isFinite(Number(d.area)) || Number(d.area) <= 0))
    errors.push("Property area must be a positive number.");
  if (d.budget && (!Number.isFinite(Number(d.budget)) || Number(d.budget) <= 0))
    errors.push("Enter a positive budget.");
  try {
    const { starts, ends } = requestTimes(d);
    if (Date.parse(starts) <= now || Date.parse(starts) > now + 366 * 86400000)
      errors.push("Choose a future appointment within one year.");
    if (d.deadline && timeParts(ends, d.timezone).date > d.deadline)
      errors.push("Choose an appointment before your inspection deadline.");
  } catch (e) {
    errors.push(e.message);
  }
  return errors;
}
export function estimatePrice(p, request) {
  const services = selectedServices(request);
  if (!services.length) return null;
  const prices = services.map((service) =>
    estimateSinglePrice(p, { ...request, service }),
  );
  return prices.some((p) => p === null)
    ? null
    : Math.round(prices.reduce((a, b) => a + b, 0) * 100) / 100;
}
function estimateSinglePrice(p, request) {
  const rate = p.pricing?.[request.service];
  if (!rate || rate.mode === "quote") return null;
  const base = Number(rate.base);
  if (!Number.isFinite(base) || base <= 0) return null;
  if (rate.mode === "fixed") return base;
  if (rate.mode === "area" && Number(request.area) > 0) {
    let area = Number(request.area);
    if (rate.unit !== request.unit)
      area *= rate.unit === "sq ft" ? 10.7639104167 : 1 / 10.7639104167;
    return (
      Math.round(
        (base +
          Math.max(0, area - Number(rate.included)) * Number(rate.extra)) *
          100,
      ) / 100
    );
  }
  return null;
}
const normalized = (s) =>
  String(s || "")
    .trim()
    .toLowerCase();
export function matchInspector(inspector, request) {
  const p = inspector.profile;
  const areaMatch =
    normalized(p.city) === normalized(request.city) ||
    (p.serviceAreas || []).some(
      (a) => normalized(a.split(",")[0]) === normalized(request.city),
    );
  const eligible =
    p.province === request.province &&
    selectedServices(request).length > 0 &&
    selectedServices(request).every((s) => (p.services || []).includes(s)) &&
    (p.propertyTypes || []).includes(request.propertyType) &&
    areaMatch;
  let available = p.availability === "accepting",
    scheduleMatch = false;
  try {
    const { starts, ends } = requestTimes(request),
      a = timeParts(starts, p.timezone),
      b = timeParts(ends, p.timezone);
    const weekday = new Intl.DateTimeFormat("en-CA", {
      weekday: "long",
      timeZone: p.timezone,
    }).format(new Date(starts));
    const hours = p.schedule?.[weekday];
    scheduleMatch =
      !!hours?.enabled &&
      a.date === b.date &&
      a.time >= hours.start &&
      b.time <= hours.end &&
      !(p.blockedDates || []).some((x) => x.from <= a.date && x.to >= a.date);
    available = available && scheduleMatch;
  } catch {
    available = false;
  }
  const price = estimatePrice(p, request),
    experience = Math.min(
      ...selectedServices(request).map((s) =>
        Math.max(0, EXPERIENCE.indexOf(p.experience?.[s])),
      ),
    );
  const language =
    !!request.language &&
    (p.languages || []).some(
      (l) => normalized(l) === normalized(request.language),
    );
  const withinBudget =
    Number(request.budget) > 0 &&
    price !== null &&
    price <= Number(request.budget);
  const reasons = [
    "Offers all selected inspection services",
    "Serves your property location",
    ...(available ? ["Preferred time fits working hours"] : []),
    ...(language ? ["Speaks your preferred language"] : []),
    ...(withinBudget ? ["Estimate within your budget"] : []),
  ];
  return {
    ...inspector,
    eligible,
    available,
    price,
    reasons,
    score:
      (available ? 100 : 0) +
      Math.max(0, experience) * 5 +
      (language ? 10 : 0) +
      (withinBudget ? 5 : 0),
  };
}
export function rankInspectors(list, request, sort = "fit") {
  return list
    .map((x) => matchInspector(x, request))
    .filter((x) => x.eligible)
    .sort((a, b) =>
      sort === "price"
        ? (a.price ?? Infinity) - (b.price ?? Infinity) || b.score - a.score
        : b.score - a.score || a.id.localeCompare(b.id),
    );
}
export function allowedActions(r, userId) {
  if (![r.client_id, r.inspector_id].includes(userId) || !userId) return [];
  const inspector = r.inspector_id === userId;
  // No client account: the inspector confirms (or changes) the time and fee
  // directly, or suggests a new time ("propose"). The client answers the
  // inspector by phone or email, and the inspector records the answer
  // ("guest_accepted" / "guest_declined").
  if (isGuest(r)) {
    if (!inspector) return [];
    if (r.status === "requested") return ["confirm", "propose", "decline"];
    if (r.status === "confirmed")
      return ["start", "confirm", "propose", "cancel"];
    if (r.status === "proposed")
      return [
        "guest_accepted",
        "guest_declined",
        "withdraw_proposal",
        "cancel",
      ];
    if (r.status === "in_progress") return ["deliver"];
    if (
      r.status === "completed" &&
      (r.report_path || r.professional_report_path)
    )
      return ["replace_report", "delete_report"];
    return [];
  }
  const actions = [];
  if (r.status === "requested" && inspector) actions.push("propose", "decline");
  if (r.status === "confirmed")
    actions.push("propose", ...(inspector ? ["start"] : []));
  if (r.status === "proposed")
    actions.push(
      ...(r.proposed_by === userId
        ? ["withdraw_proposal"]
        : ["approve", "reject_proposal"]),
    );
  if (["requested", "proposed", "confirmed"].includes(r.status))
    actions.push("cancel");
  if (r.status === "in_progress" && inspector) actions.push("deliver");
  if (
    r.status === "completed" &&
    inspector &&
    (r.report_path || r.professional_report_path)
  )
    actions.push("replace_report", "delete_report");
  return actions;
}

// After a report is delivered, the client reviews it (supabase/05-client-review.sql):
// "review" = waiting for the client, "question" = the client asked something and is
// waiting for an answer, "all_done" = the client confirmed everything is OK.
// null before a report is delivered.
export function reviewStage(r) {
  if (r.status !== "completed") return null;
  if (r.client_done_at) return "all_done";
  if (r.question_open_at) return "question";
  return "review";
}

// The status badge as the person looking at the request should read it.
// my_review_rating (client only, when reviews are loaded): null = not rated
// yet, 1-5 = the stars the client gave (supabase/07-inspector-reviews.sql).
export function badgeFor(r, userId) {
  const inspector = r.inspector_id === userId;
  if (inspector && r.status === "requested")
    return { key: "requested", label: "New request" };
  // Clients without an account have no review step in NIDEL.
  if (isGuest(r) && r.status === "completed")
    return { key: "completed", label: "Report sent" };
  const stage = reviewStage(r);
  if (stage === "all_done" && !inspector && r.my_review_rating === null)
    return { key: "review_pending", label: "Review pending" };
  if (stage === "all_done" && !inspector && r.my_review_rating > 0)
    return { key: "reviewed", label: "Reviewed" };
  if (stage === "all_done") return { key: "all_done", label: "All done" };
  if (stage === "question")
    return {
      key: "question",
      label: inspector ? "Question to answer" : "Question sent",
    };
  if (stage === "review")
    return {
      key: "completed",
      label: inspector ? "Waiting for client" : STATUS.completed,
    };
  // A proposal the person sent themselves waits for the other person.
  if (r.status === "proposed" && r.proposed_by === userId)
    return {
      key: "proposed",
      label: inspector ? "Waiting for client" : "Waiting for inspector",
    };
  return { key: r.status, label: STATUS[r.status] || r.status };
}

// Filters above the list of inspections. Inspectors also see where each
// delivered report stands with the client. "Waiting for client" also lists
// the inspector's own proposals that the client has not answered yet.
export const INBOX_FILTERS = {
  client: [
    ["all", "All"],
    ["active", "Active"],
    ["reports", "Reports"],
    ["review_pending", "Review pending"],
  ],
  // CLIENT-OFF: the client-review filters ("Questions to answer", "Waiting for
  // client", "All done") only apply to clients with accounts. They still work
  // in inFilter for old inspections:
  // ["questions", "Questions to answer"], ["waiting", "Waiting for client"],
  // ["all_done", "All done"],
  inspector: [
    ["active", "Active"],
    ["new", "New"],
    ["upcoming", "Upcoming"],
    ["done", "Reports sent"],
    ["all", "All"],
  ],
};
export function inFilter(r, filter) {
  const stage = reviewStage(r);
  if (filter === "active")
    return !["cancelled", "declined", "completed"].includes(r.status);
  if (filter === "new") return r.status === "requested";
  if (filter === "upcoming")
    return ["confirmed", "in_progress", "proposed"].includes(r.status);
  if (filter === "done") return r.status === "completed";
  if (filter === "closed") return ["cancelled", "declined"].includes(r.status);
  if (filter === "reports") return r.status === "completed";
  if (filter === "questions") return stage === "question";
  if (filter === "waiting")
    return (
      stage === "review" ||
      (r.status === "proposed" && r.proposed_by === r.inspector_id)
    );
  if (filter === "all_done") return stage === "all_done";
  if (filter === "review_pending")
    return stage === "all_done" && r.my_review_rating === null;
  return true;
}

// Names shown in Messages & activity ("Jamie Chen · accepted the proposal").
// Actions without a name here show their own name ("report delivered").
const EVENT_NAMES = {
  requested: "sent the request",
  propose: "proposed a time & fee",
  approve: "accepted the proposal",
  reject_proposal: "declined the proposal",
  withdraw_proposal: "withdrew the proposal",
  guest_accepted: "marked the new time as accepted by the client",
  guest_declined: "marked the new time as declined by the client",
  decline: "declined the request",
  cancel: "cancelled the inspection",
  start: "started the inspection",
  file_added: "added a file",
  information_ask: "asked for more details",
  information_reply: "replied with details",
  information_resolve: "marked the details as reviewed",
  question: "question about the report",
  client_done: "everything is OK",
  review_posted: "left a review",
  review_updated: "updated the review",
  review_replied: "replied to the review",
};
export const eventName = (action) =>
  EVENT_NAMES[action] || String(action || "").replaceAll("_", " ");

// Client progress: Requested → Confirmed → Inspection → Report ready → All done
// (→ Review, when reviews are loaded).
// Returns the steps (label, note, done) and the index of the current one.
export function progressSteps(r) {
  const confirmed =
    ["confirmed", "in_progress", "completed"].includes(r.status) ||
    r.prior_status === "confirmed";
  const stage = reviewStage(r);
  const steps = [
    { label: "Requested", note: "Sent to " + r.inspector_name, done: true },
    {
      label: "Confirmed",
      note: confirmed
        ? formatTime(r.starts_at, r.timezone)
        : r.status === "proposed" && r.proposed_by !== r.client_id
          ? "Review the proposal"
          : "Waiting for the inspector",
      done: confirmed,
    },
    {
      label: "Inspection",
      note: r.started_at
        ? "Started " + formatTime(r.started_at, r.timezone)
        : "On the appointment day",
      done: r.status === "completed",
    },
    {
      label: "Report ready",
      note:
        r.status === "completed"
          ? "Open it in Your reports"
          : "After the visit",
      done: r.status === "completed",
    },
    {
      label: "All done",
      note:
        stage === "all_done"
          ? "You confirmed everything is OK"
          : stage === "question"
            ? "After your question is answered"
            : stage === "review"
              ? "Tell your inspector if everything is OK"
              : "After you review the report",
      done: stage === "all_done",
    },
  ];
  // Clients also see the review step once reviews are loaded (my_review_rating
  // is null before they rate, then 1-5).
  if (r.my_review_rating !== undefined) {
    const n = r.my_review_rating;
    steps.push({
      label: "Review",
      note: n
        ? `You rated ${n} ${n === 1 ? "star" : "stars"}`
        : stage === "all_done"
          ? "Rate your inspector"
          : "After everything is OK",
      done: n > 0,
    });
  }
  const current = steps.findIndex((s) => !s.done);
  return { steps, current };
}

// The four progress steps of an inspection (see ProgressSteps.jsx).
// events (optional) give the dates of "Confirmed".
// Returns { steps: [{ key, label, done, at }], closed: "" | "declined" | "cancelled" }.
export function progressFor(r, events = []) {
  const first = (actions) =>
    events.find((e) => actions.includes(e.action))?.created_at || null;
  const confirmed =
    ["confirmed", "in_progress", "completed"].includes(r.status) ||
    r.prior_status === "confirmed" ||
    !!r.confirmedAt;
  const inspected =
    ["in_progress", "completed"].includes(r.status) || !!r.started_at;
  const steps = [
    {
      key: "requested",
      label: "Requested",
      done: true,
      at: r.created_at || r.requestedAt || null,
    },
    {
      key: "confirmed",
      label: "Confirmed",
      done: confirmed,
      at: r.confirmedAt || first(["confirm", "approve", "guest_accepted"]),
    },
    {
      key: "inspected",
      label: "Inspected",
      done: inspected,
      at: r.started_at || r.startedAt || first(["start"]),
    },
    {
      key: "report",
      label: "Report sent",
      done: r.status === "completed",
      at:
        r.report_delivered_at ||
        r.reportAt ||
        first(["report_delivered", "professional_report_delivered"]),
    },
  ];
  return {
    steps,
    closed: ["declined", "cancelled"].includes(r.status) ? r.status : "",
    // A new time was suggested and the client hasn't answered yet.
    waiting: r.status === "proposed",
  };
}

// A new request from the booking page, for this inspector's public profile.
export function newGuestRequest(profile = {}) {
  const country = profile.country || "CA";
  return {
    country,
    address: "",
    city: "",
    province: profile.province || "",
    postal: "",
    propertyType:
      (profile.propertyTypes || []).find((t) => t === "Detached home") ||
      (profile.propertyTypes || [])[0] ||
      "",
    services: [],
    area: "",
    unit: "sq ft",
    date: "",
    time: "09:00",
    duration: "3",
    timezone:
      profile.timezone || zoneForRegion(country, profile.province || ""),
    deadline: "",
    clientRole: "",
    contactName: "",
    email: "",
    phone: "",
    language: "",
    notes: "",
  };
}
export const CLIENT_ROLES = [
  "Home buyer",
  "Home owner",
  "Seller",
  "Real estate agent",
  "Other",
];
export const BOOKING_STEPS = ["What & where", "When", "Your details", "Review"];
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
// Errors for one step of the booking page, by field: { address: "Enter …" }.
// An empty object means the step is complete.
export function guestRequestErrors(d, step, now = Date.now()) {
  const e = {};
  if (step === 0) {
    if (!(d.services || []).length)
      e.services = "Choose at least one inspection.";
    if (!d.propertyType) e.propertyType = "Choose the type of property.";
    if (d.address.trim().length < 5) e.address = "Enter the street address.";
    if (d.city.trim().length < 2) e.city = "Enter the city.";
    if (!regionsFor(d.country).includes(d.province))
      e.province =
        d.country === "US" ? "Choose the state." : "Choose the province.";
    if (!validPostal(d.postal, d.country))
      e.postal =
        d.country === "US"
          ? "Enter a 5-digit ZIP code."
          : "Enter a postal code like M5V 2T6.";
    if (d.area && !(Number(d.area) > 0))
      e.area = "Enter the size as a number, or leave it empty.";
  }
  if (step === 1) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) e.date = "Choose a date.";
    else if (!/^\d{2}:\d{2}$/.test(d.time)) e.time = "Choose a start time.";
    else
      try {
        const { starts, ends } = requestTimes(d);
        if (Date.parse(starts) <= now) e.time = "Choose a time in the future.";
        else if (Date.parse(starts) > now + 366 * 86400000)
          e.date = "Choose a date within the next year.";
        else if (d.deadline && timeParts(ends, d.timezone).date > d.deadline)
          e.date = "Choose a date on or before your deadline.";
      } catch (error) {
        e.time = error.message;
      }
  }
  if (step === 2) {
    if (d.contactName.trim().length < 2) e.contactName = "Enter your name.";
    if (!EMAIL.test(d.email.trim())) e.email = "Enter a valid email address.";
    const digits = d.phone.replace(/\D/g, "").length;
    if (digits < 10 || digits > 15)
      e.phone = "Enter a phone number with the area code.";
  }
  return e;
}
