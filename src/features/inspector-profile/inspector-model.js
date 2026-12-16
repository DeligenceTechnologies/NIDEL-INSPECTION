/*
INSPECTOR PROFILE DATA AND RULES: No React or network calls here.
The profile page uses these defaults, allowed choices and validation functions.
Step numbers start at 0 in code: 0 is Business details and 5 is Review.
Browser validation guides users; it does not verify credentials or replace server checks.
*/
// Step titles are shared by navigation and validation.
export const STEPS = [
  "Business details",
  "Services & experience",
  "Service area",
  "Fees & availability",
  "Credentials & documents",
  "Review",
];
// Countries NIDEL works in. The country decides the province/state list, the
// postal or ZIP code format, the currency and the time zones.
export const COUNTRIES = [
  {
    code: "CA",
    name: "Canada",
    region: "Province or territory",
    postal: "Postal code",
    postalHint: "M5V 2T6",
    currency: "CAD",
  },
  {
    code: "US",
    name: "United States",
    region: "State",
    postal: "ZIP code",
    postalHint: "98101",
    currency: "USD",
  },
];
export const countryOf = (code) =>
  COUNTRIES.find((c) => c.code === code) || COUNTRIES[0];
export const PROVINCES = [
  "Alberta",
  "British Columbia",
  "Manitoba",
  "New Brunswick",
  "Newfoundland and Labrador",
  "Northwest Territories",
  "Nova Scotia",
  "Nunavut",
  "Ontario",
  "Prince Edward Island",
  "Quebec",
  "Saskatchewan",
  "Yukon",
];
export const STATES = [
  "Alabama",
  "Alaska",
  "Arizona",
  "Arkansas",
  "California",
  "Colorado",
  "Connecticut",
  "Delaware",
  "District of Columbia",
  "Florida",
  "Georgia",
  "Hawaii",
  "Idaho",
  "Illinois",
  "Indiana",
  "Iowa",
  "Kansas",
  "Kentucky",
  "Louisiana",
  "Maine",
  "Maryland",
  "Massachusetts",
  "Michigan",
  "Minnesota",
  "Mississippi",
  "Missouri",
  "Montana",
  "Nebraska",
  "Nevada",
  "New Hampshire",
  "New Jersey",
  "New Mexico",
  "New York",
  "North Carolina",
  "North Dakota",
  "Ohio",
  "Oklahoma",
  "Oregon",
  "Pennsylvania",
  "Rhode Island",
  "South Carolina",
  "South Dakota",
  "Tennessee",
  "Texas",
  "Utah",
  "Vermont",
  "Virginia",
  "Washington",
  "West Virginia",
  "Wisconsin",
  "Wyoming",
];
export const REGIONS = { CA: PROVINCES, US: STATES };
export const regionsFor = (country) => REGIONS[country] || PROVINCES;
// Time zones by country, with the names people use for them.
export const ZONE_NAMES = {
  "America/St_Johns": "Newfoundland Time",
  "America/Halifax": "Atlantic Time",
  "America/Toronto": "Eastern Time",
  "America/Winnipeg": "Central Time",
  "America/Regina": "Saskatchewan (Central, no DST)",
  "America/Edmonton": "Mountain Time",
  "America/Vancouver": "Pacific Time",
  "America/Whitehorse": "Yukon Time",
  "America/Iqaluit": "Eastern Time (Nunavut)",
  "America/Yellowknife": "Mountain Time (NWT)",
  "America/New_York": "Eastern Time",
  "America/Chicago": "Central Time",
  "America/Denver": "Mountain Time",
  "America/Phoenix": "Arizona (Mountain, no DST)",
  "America/Los_Angeles": "Pacific Time",
  "America/Anchorage": "Alaska Time",
  "Pacific/Honolulu": "Hawaii Time",
};
export const ZONES_BY_COUNTRY = {
  CA: [
    "America/St_Johns",
    "America/Halifax",
    "America/Toronto",
    "America/Winnipeg",
    "America/Regina",
    "America/Edmonton",
    "America/Vancouver",
    "America/Whitehorse",
    "America/Iqaluit",
    "America/Yellowknife",
  ],
  US: [
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Phoenix",
    "America/Los_Angeles",
    "America/Anchorage",
    "Pacific/Honolulu",
  ],
};
export const ZONES = [...ZONES_BY_COUNTRY.CA, ...ZONES_BY_COUNTRY.US];
export const zonesFor = (country) =>
  ZONES_BY_COUNTRY[country] || ZONES_BY_COUNTRY.CA;
// "America/Toronto" -> "Eastern Time".
export const zoneLabel = (zone) => ZONE_NAMES[zone] || zone || "";
// The usual time zone for a province or state (the user can change it).
const REGION_ZONES = {
  "Newfoundland and Labrador": "America/St_Johns",
  "Nova Scotia": "America/Halifax",
  "New Brunswick": "America/Halifax",
  "Prince Edward Island": "America/Halifax",
  Quebec: "America/Toronto",
  Ontario: "America/Toronto",
  Manitoba: "America/Winnipeg",
  Saskatchewan: "America/Regina",
  Alberta: "America/Edmonton",
  "British Columbia": "America/Vancouver",
  Yukon: "America/Whitehorse",
  "Northwest Territories": "America/Yellowknife",
  Nunavut: "America/Iqaluit",
  Arizona: "America/Phoenix",
  Alaska: "America/Anchorage",
  Hawaii: "Pacific/Honolulu",
  California: "America/Los_Angeles",
  Nevada: "America/Los_Angeles",
  Oregon: "America/Los_Angeles",
  Washington: "America/Los_Angeles",
  Colorado: "America/Denver",
  Idaho: "America/Denver",
  Montana: "America/Denver",
  "New Mexico": "America/Denver",
  Utah: "America/Denver",
  Wyoming: "America/Denver",
  Alabama: "America/Chicago",
  Arkansas: "America/Chicago",
  Illinois: "America/Chicago",
  Iowa: "America/Chicago",
  Kansas: "America/Chicago",
  Louisiana: "America/Chicago",
  Minnesota: "America/Chicago",
  Mississippi: "America/Chicago",
  Missouri: "America/Chicago",
  Nebraska: "America/Chicago",
  "North Dakota": "America/Chicago",
  Oklahoma: "America/Chicago",
  "South Dakota": "America/Chicago",
  Tennessee: "America/Chicago",
  Texas: "America/Chicago",
  Wisconsin: "America/Chicago",
};
export const zoneForRegion = (country, region) =>
  REGION_ZONES[region] ||
  (country === "US" ? "America/New_York" : "America/Toronto");
export const currencyFor = (country) => countryOf(country).currency;
export const SERVICE_GROUPS = {
  Residential: [
    "Pre-purchase home inspection",
    "Pre-listing home inspection",
    "New-home inspection",
    "Home maintenance inspection",
  ],
  Commercial: [
    "Property Condition Assessment (PCA)",
    "Pre-purchase commercial inspection",
    "Capital needs assessment",
  ],
  "Building systems": [
    "Roof inspection",
    "Building envelope",
    "HVAC inspection",
    "Electrical inspection",
    "Plumbing inspection",
    "Structural assessment",
  ],
  "Specialist services": [
    "Radon measurement",
    "Thermal imaging",
    "Drone / aerial inspection",
    "Septic system",
    "Well water testing",
    "Mould assessment",
    "Phase I environmental assessment",
    "Phase II environmental assessment",
    "Accessibility assessment",
  ],
};
export const PROPERTY_TYPES = [
  "Detached home",
  "Townhouse",
  "Condominium",
  "Duplex / small multi-unit",
  "Apartment building",
  "Office",
  "Retail",
  "Industrial",
  "Hospitality",
  "Mixed-use",
  "Institutional",
  "Other",
];
export const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export const EXPERIENCE = [
  "Training / supervised work",
  "1–10 inspections",
  "11–50 inspections",
  "51–200 inspections",
  "201+ inspections",
];
// Create a fresh draft, prefilled with account name/company where available.
export function blankProfile(user = {}) {
  return {
    name: user.name || "",
    company: user.company || "",
    businessType: "Independent inspector",
    phone: "",
    website: "",
    bio: "",
    years: "",
    languages: ["English"],
    address: "",
    country: "CA",
    city: "",
    province: "",
    postal: "",
    services: [],
    experience: {},
    propertyTypes: [],
    serviceAreas: [],
    radius: "50",
    travelNotes: "",
    timezone: "America/Toronto",
    pricing: {},
    availability: "accepting",
    schedule: Object.fromEntries(
      DAYS.map((day) => [
        day,
        { enabled: false, start: "09:00", end: "17:00" },
      ]),
    ),
    capacity: "2",
    buffer: "60",
    turnaround: "2",
    blockedDates: [],
    licenceStatus: "",
    licenceNumber: "",
    licenceIssuer: "",
    licenceExpiry: "",
    businessLicence: "",
    credentialNotes: "",
    insuranceStatus: "",
    insurer: "",
    eoCoverage: "",
    liabilityCoverage: "",
    insuranceExpiry: "",
    radonCertification: "",
    attestation: false,
  };
}
// Merge stored values with defaults. Spread (...) copies properties; later values override earlier ones.
export function hydrateProfile(data, user) {
  const base = blankProfile(user);
  return {
    ...base,
    ...data,
    // Profiles saved before the USA was added are Canadian.
    country: data?.country || "CA",
    schedule: { ...base.schedule, ...data?.schedule },
    pricing: data?.pricing || {},
    experience: data?.experience || {},
  };
}
// Canadian postal codes: uppercase with a space (M5V 2T6). ZIP codes stay as typed.
export function normalizePostal(value, country = "CA") {
  const v = String(value || "").trim();
  if (country === "US") return v.replace(/\s/g, "");
  return v
    .replace(/\s/g, "")
    .toUpperCase()
    .replace(/^(.{3})(.+)$/, "$1 $2");
}
// Check the postal or ZIP code format; this does not confirm the address exists.
export function validPostal(value, country = "CA") {
  const v = String(value || "").trim();
  if (country === "US") return /^\d{5}(-\d{4})?$/.test(v);
  return /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTVWXYZ] ?\d[ABCEGHJ-NPRSTVWXYZ]\d$/i.test(
    v,
  );
}
// Return readable errors for one step. An empty array means it passes. today defaults to the UTC date.
export function validateStep(
  d,
  step,
  today = new Date().toISOString().slice(0, 10),
) {
  const errors = [];
  const need = (test, text) => {
    if (!test) errors.push(text);
  };
  // Step 1 checks contact details and optional website/experience.
  if (step === 0) {
    need(d.name.trim().length >= 2, "Enter your full name.");
    need(
      d.phone.replace(/\D/g, "").length >= 10 &&
        d.phone.replace(/\D/g, "").length <= 15,
      "Enter a valid contact phone number.",
    );
    need(d.languages.length > 0, "Select at least one language.");
    if (d.website)
      need(
        /^https?:\/\/[^\s.]+\.[^\s]+$/.test(d.website),
        "Enter a website starting with https://.",
      );
    if (d.years !== "")
      need(
        Number(d.years) >= 0 && Number(d.years) <= 70,
        "Years of experience must be between 0 and 70.",
      );
  }
  // Step 2 requires services, property types and experience per service.
  if (step === 1) {
    need(d.services.length > 0, "Select at least one inspection service.");
    need(d.propertyTypes.length > 0, "Select at least one property type.");
    d.services.forEach((s) =>
      need(
        EXPERIENCE.includes(d.experience[s]),
        `Choose an experience range for ${s}.`,
      ),
    );
  }
  // Step 3 checks base location, service areas and time zone.
  if (step === 2) {
    const country = d.country || "CA";
    need(
      COUNTRIES.some((c) => c.code === country),
      "Choose Canada or the United States.",
    );
    need(
      regionsFor(country).includes(d.province),
      country === "US"
        ? "Choose your home state."
        : "Choose your home province or territory.",
    );
    need(d.city.trim().length > 0, "Enter your base city.");
    need(
      validPostal(d.postal, country),
      country === "US"
        ? "Enter a 5-digit ZIP code."
        : "Enter a valid Canadian postal code.",
    );
    need(d.serviceAreas.length > 0, "Add at least one city or service area.");
    need(zonesFor(country).includes(d.timezone), "Choose a time zone.");
  }
  // Step 4 checks pricing, working hours, capacity and blocked-date ranges.
  if (step === 3) {
    d.services.forEach((s) => {
      const p = d.pricing[s] || {};
      need(
        ["quote", "fixed", "area"].includes(p.mode),
        `Choose how you price ${s}.`,
      );
      if (p.mode === "fixed" || p.mode === "area")
        need(
          p.base !== "" &&
            Number.isFinite(Number(p.base)) &&
            Number(p.base) > 0,
          `Enter a positive base fee for ${s}.`,
        );
      if (p.mode === "area") {
        need(Number(p.included) > 0, `Enter the included area for ${s}.`);
        need(
          Number(p.extra) >= 0 && p.extra !== "",
          `Enter the extra-area rate for ${s}.`,
        );
        need(["sq ft", "m²"].includes(p.unit), `Choose area units for ${s}.`);
      }
    });
    need(
      Number(d.turnaround) > 0 && Number(d.turnaround) <= 30,
      "Report turnaround must be 1–30 business days.",
    );
    need(
      Number(d.capacity) >= 1 && Number(d.capacity) <= 20,
      "Daily capacity must be 1–20 visits.",
    );
    need(
      Number(d.buffer) >= 0 && Number(d.buffer) <= 480,
      "Travel buffer must be 0–480 minutes.",
    );
    if (d.availability === "accepting") {
      need(
        DAYS.some((day) => d.schedule[day]?.enabled),
        "Choose at least one working day.",
      );
      DAYS.forEach((day) => {
        const x = d.schedule[day];
        if (x?.enabled)
          need(
            x.start && x.end && x.start < x.end,
            `${day}: closing time must be later than opening time.`,
          );
      });
    }
    d.blockedDates.forEach((x) =>
      need(
        x.from && x.to && x.from <= x.to,
        "Check the start and end of each blocked period.",
      ),
    );
  }
  // Step 5 checks licence/insurance details when applicable. These checks do not verify the documents.
  if (step === 4) {
    need(
      ["licensed", "not-required", "pending"].includes(d.licenceStatus),
      "Select your licence status.",
    );
    if (d.licenceStatus === "licensed") {
      need(
        d.licenceNumber.trim() && d.licenceIssuer.trim(),
        "Enter your licence number and issuing authority.",
      );
      need(
        d.licenceExpiry && d.licenceExpiry >= today,
        "Enter a current licence expiry date.",
      );
    }
    need(
      ["insured", "pending", "not-held"].includes(d.insuranceStatus),
      "Select your insurance status.",
    );
    if (d.insuranceStatus === "insured") {
      need(d.insurer.trim(), "Enter your insurance provider.");
      need(
        Number(d.eoCoverage) > 0 && Number(d.liabilityCoverage) > 0,
        "Enter E&O and general liability coverage amounts.",
      );
      need(
        d.insuranceExpiry && d.insuranceExpiry >= today,
        "Enter a current insurance expiry date.",
      );
    }
  }
  // Step 6 requires the accuracy confirmation.
  if (step === 5)
    need(d.attestation, "Confirm that your profile details are accurate.");
  return errors;
}
// Progress counts valid information sections (steps 0-4); final confirmation is excluded.
export function completion(d) {
  return Math.round(
    ([0, 1, 2, 3, 4].filter((i) => validateStep(d, i).length === 0).length /
      5) *
      100,
  );
}
// Collect all errors with their step numbers so the page can jump to the first problem.
export function validateAll(d) {
  return STEPS.flatMap((_, step) =>
    validateStep(d, step).map((message) => ({ step, message })),
  );
}
// Replace unsafe filename characters and limit the storage filename length.
export function safeDocumentName(name) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120);
}
// Accept non-empty files up to 10 MB; inspect leading bytes for PDF/PNG/JPEG signatures.
// This is a basic format check, not malware scanning or credential verification.
export async function validateDocument(file) {
  if (file.size === 0 || file.size > 10 * 1024 * 1024)
    throw new Error("Choose a non-empty file smaller than 10 MB.");
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const pdf =
    bytes[0] === 37 &&
    bytes[1] === 80 &&
    bytes[2] === 68 &&
    bytes[3] === 70 &&
    bytes[4] === 45;
  const png =
    bytes[0] === 137 &&
    bytes[1] === 80 &&
    bytes[2] === 78 &&
    bytes[3] === 71 &&
    bytes[4] === 13 &&
    bytes[5] === 10 &&
    bytes[6] === 26 &&
    bytes[7] === 10;
  const jpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (!(
    (pdf && file.type === "application/pdf") ||
    (png && file.type === "image/png") ||
    (jpg && file.type === "image/jpeg")
  ))
    throw new Error("Use an actual PDF, JPG or PNG document.");
}
