/*
DESIGN PREVIEWS of the public pages (development only), with a made-up
inspector. Nothing is saved or sent. See src/app/DevPreviews.jsx.
*/
import React, { useState } from "react";
import { ProfessionalProfile } from "../components/PublicProfile.jsx";
import GuestBookingPage from "../pages/GuestBookingPage.jsx";
import GuestRequestPage from "../pages/GuestRequestPage.jsx";
import {
  previewReviewService,
  sampleReviews,
} from "../../reviews/review-service.js";
import { DAYS } from "../../inspector-profile/inspector-model.js";

const ID = "preview";
export const sampleRecord = {
  id: ID,
  profile: {
    name: "Alex Morgan",
    company: "Morgan Home Inspections",
    bio: "I've inspected homes across the Greater Toronto Area for twelve years. I walk the property with you, explain what matters and what doesn't, and send a clear report with photos the next morning.",
    city: "Toronto",
    province: "Ontario",
    country: "CA",
    languages: ["English", "French"],
    years: "12",
    turnaround: "1",
    availability: "accepting",
    timezone: "America/Toronto",
    licenceStatus: "licensed",
    insuranceStatus: "insured",
    services: [
      "Pre-purchase home inspection",
      "Pre-listing home inspection",
      "Radon measurement",
      "Thermal imaging",
    ],
    pricing: {
      "Pre-purchase home inspection": { mode: "fixed", base: "450" },
      "Pre-listing home inspection": { mode: "fixed", base: "425" },
      "Radon measurement": { mode: "fixed", base: "175" },
      "Thermal imaging": { mode: "quote" },
    },
    experience: {
      "Pre-purchase home inspection": "201+ inspections",
      "Pre-listing home inspection": "51–200 inspections",
      "Radon measurement": "51–200 inspections",
      "Thermal imaging": "11–50 inspections",
    },
    propertyTypes: [
      "Detached home",
      "Townhouse",
      "Condominium",
      "Duplex / small multi-unit",
    ],
    serviceAreas: ["Mississauga", "Oakville", "Burlington", "Etobicoke"],
    schedule: Object.fromEntries(
      DAYS.map((d, i) => [d, { enabled: i < 6, start: "08:00", end: "18:00" }]),
    ),
  },
};

const reviews = previewReviewService({ seed: sampleReviews(ID) });
const wait = (v, ms = 400) => new Promise((ok) => setTimeout(() => ok(v), ms));
const previewApi = {
  ...reviews,
  photo: async () => "",
  directory: () => wait([sampleRecord], 150),
  calendar: (id, first) => {
    const [y, m] = first.split("-").map(Number);
    const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const today = new Date().toISOString().slice(0, 10);
    return wait(
      Array.from({ length: count }, (_, i) => {
        const day = `${first.slice(0, 7)}-${String(i + 1).padStart(2, "0")}`;
        const dow = new Date(day + "T12:00:00Z").getUTCDay();
        const status =
          day <= today || dow === 0
            ? "unavailable"
            : (i + 1) % 7 === 3
              ? "booked"
              : (i + 1) % 5 === 0
                ? "limited"
                : "available";
        return { day, status };
      }),
      250,
    );
  },
  guestCreate: (id, inspector, details, starts) =>
    wait({
      id,
      token: "00000000-0000-4000-8000-0000000000aa",
      uploadToken: "00000000-0000-4000-8000-0000000000bb",
      timezone: details.timezone,
      currency: "CAD",
      starts,
    }),
  guestUpload: () => wait({ ok: true }, 300),
};

export function PublicProfilePreview({ navigate }) {
  return (
    <ProfessionalProfile
      record={sampleRecord}
      api={previewApi}
      bookHref="/dev/book"
      onBook={() => navigate("/dev/book")}
    />
  );
}

export function BookingPreview({ navigate }) {
  return (
    <GuestBookingPage
      id={ID}
      record={sampleRecord}
      api={previewApi}
      photos={previewApi}
      navigate={() => navigate("/dev/guest-request?status=requested")}
    />
  );
}

const HOUR = 3600000;
function samplePage(status) {
  const at = (h) => new Date(Date.now() + h * HOUR).toISOString();
  const base = {
    status,
    inspectorId: ID,
    inspectorName: "Alex Morgan",
    inspectorPhoto: null,
    clientName: "Jamie Chen",
    address: "27 Birch Lane",
    city: "Oakville",
    province: "Ontario",
    postal: "L6J 2X4",
    country: "CA",
    propertyType: "Detached home",
    services: ["Pre-purchase home inspection", "Radon measurement"],
    startsAt: at(70),
    endsAt: at(73),
    timezone: "America/Toronto",
    price: null,
    currency: "CAD",
    requestedAt: at(-120),
    confirmedAt: null,
    startedAt: null,
    reportAt: null,
    reports: {},
    reportsExpired: false,
    canReview: false,
    review: null,
    closedNote: null,
  };
  if (status === "requested") return base;
  if (status === "proposed")
    return {
      ...base,
      proposal: {
        startsAt: at(94),
        endsAt: at(97),
        price: 625,
        message: "I'm booked that morning. Thursday afternoon works well.",
        sentAt: at(-2),
        inspectorEmail: "alex@example.com",
      },
    };
  if (status === "declined")
    return {
      ...base,
      closedNote: "Reason: I'm fully booked that week. Sorry!",
    };
  const confirmed = { ...base, price: 625, confirmedAt: at(-100) };
  if (status === "confirmed") return confirmed;
  return {
    ...confirmed,
    startsAt: at(-50),
    endsAt: at(-47),
    startedAt: at(-50),
    reportAt: at(-30),
    reportNumber: "NI-2026-0151",
    reports: { basic: { url: "#preview", expires: at(138) } },
    canReview: true,
  };
}

export function GuestRequestPreview({ status }) {
  const [page] = useState(() => samplePage(status));
  const api = {
    guestRequest: () => wait(page, 200),
    guestReview: (token, rating, body) => wait({ rating, body, reply: "" }),
  };
  return (
    <GuestRequestPage
      token="00000000-0000-4000-8000-0000000000aa"
      api={api}
      photos={previewApi}
    />
  );
}
