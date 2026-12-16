/*
DESIGN PREVIEW DATA: sample inspection requests and an in-memory booking
service for the /dev/... previews. Nothing here reaches Supabase. All names,
addresses and prices are made up.
*/
const HOUR = 3600000;
// A time `days` from today at `hour` (local time in Toronto, winter: UTC-5).
function at(days, hour, minute = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hour + 5, minute, 0, 0);
  return d.toISOString();
}
const later = (iso, hours) =>
  new Date(Date.parse(iso) + hours * HOUR).toISOString();

const base = (over) => ({
  client_id: null,
  inspector_id: "preview",
  inspector_name: "Alex Morgan",
  timezone: "America/Toronto",
  currency: "CAD",
  version: 1,
  price: null,
  report_path: null,
  professional_report_path: null,
  prior_status: null,
  proposal: null,
  started_at: null,
  report_delivered_at: null,
  client_report_links: {},
  ...over,
  ends_at: over.ends_at || later(over.starts_at, 3),
});

export function sampleRequests() {
  const today = at(0, 14);
  return [
    base({
      id: "a0000000-0000-4000-8000-000000000001",
      status: "requested",
      client_name: "Jamie Chen",
      client_email: "jamie.chen@example.com",
      created_at: new Date(Date.now() - 2 * HOUR).toISOString(),
      starts_at: at(3, 10),
      details: {
        country: "CA",
        address: "27 Birch Lane",
        city: "Oakville",
        province: "Ontario",
        postal: "L6J 2X4",
        propertyType: "Detached home",
        services: ["Pre-purchase home inspection", "Radon measurement"],
        area: "2400",
        unit: "sq ft",
        deadline: at(6, 0).slice(0, 10),
        clientRole: "Home buyer",
        contactName: "Jamie Chen",
        email: "jamie.chen@example.com",
        phone: "416 555 0101",
        notes:
          "Conditional offer, 5 business days. Lockbox on the side door, code from the listing agent.",
      },
    }),
    base({
      id: "a0000000-0000-4000-8000-000000000002",
      status: "requested",
      client_name: "Priya Shah",
      client_email: "priya@shahrealty.example",
      created_at: new Date(Date.now() - 20 * HOUR).toISOString(),
      starts_at: at(5, 13),
      details: {
        country: "CA",
        address: "1180 Queen St W, Unit 604",
        city: "Toronto",
        province: "Ontario",
        postal: "M6J 1J3",
        propertyType: "Condominium",
        services: ["Pre-purchase home inspection"],
        clientRole: "Real estate agent",
        contactName: "Priya Shah",
        email: "priya@shahrealty.example",
        phone: "647 555 0148",
        notes: "Buyer will attend. Concierge needs 24 hours notice.",
      },
    }),
    base({
      id: "a0000000-0000-4000-8000-000000000003",
      status: "confirmed",
      client_name: "Maria Rossi",
      client_email: "maria.rossi@example.com",
      created_at: new Date(Date.now() - 4 * 24 * HOUR).toISOString(),
      starts_at: today,
      price: 475,
      report_number: "NI-2026-0142",
      details: {
        country: "CA",
        address: "212 Elm Street",
        city: "Burlington",
        province: "Ontario",
        postal: "L7R 2H8",
        propertyType: "Detached home",
        services: ["Pre-purchase home inspection"],
        area: "1850",
        unit: "sq ft",
        clientRole: "Home buyer",
        contactName: "Maria Rossi",
        email: "maria.rossi@example.com",
        phone: "905 555 0177",
        notes: "Seller's dog will be in the garage.",
      },
    }),
    base({
      id: "a0000000-0000-4000-8000-000000000004",
      status: "confirmed",
      client_name: "Daniel Okafor",
      client_email: "d.okafor@example.com",
      created_at: new Date(Date.now() - 3 * 24 * HOUR).toISOString(),
      starts_at: at(1, 9),
      price: 520,
      report_number: "NI-2026-0143",
      details: {
        country: "CA",
        address: "48 Maple Crescent",
        city: "Mississauga",
        province: "Ontario",
        postal: "L5M 4G2",
        propertyType: "Townhouse",
        services: ["Pre-purchase home inspection", "Thermal imaging"],
        clientRole: "Home buyer",
        contactName: "Daniel Okafor",
        email: "d.okafor@example.com",
        phone: "289 555 0102",
      },
    }),
    base({
      id: "a0000000-0000-4000-8000-000000000005",
      status: "completed",
      client_name: "Sofia Martins",
      client_email: "sofia.m@example.com",
      created_at: new Date(Date.now() - 12 * 24 * HOUR).toISOString(),
      starts_at: at(-4, 10),
      started_at: at(-4, 10, 5),
      price: 450,
      report_number: "NI-2026-0139",
      report_path: "preview/report.pdf",
      report_delivered_at: at(-3, 17),
      client_report_links: { basic: { expires: at(4, 17) } },
      details: {
        country: "CA",
        address: "9 Harbour View Road",
        city: "Hamilton",
        province: "Ontario",
        postal: "L8L 1A1",
        propertyType: "Detached home",
        services: ["Pre-purchase home inspection"],
        contactName: "Sofia Martins",
        email: "sofia.m@example.com",
        phone: "905 555 0190",
      },
    }),
    base({
      id: "a0000000-0000-4000-8000-000000000006",
      status: "declined",
      client_name: "Chris Bell",
      client_email: "chris.bell@example.com",
      created_at: new Date(Date.now() - 6 * 24 * HOUR).toISOString(),
      starts_at: at(2, 8),
      details: {
        country: "CA",
        address: "3400 Lakeshore Rd E",
        city: "Kingston",
        province: "Ontario",
        postal: "K7L 3N6",
        propertyType: "Detached home",
        services: ["Pre-purchase home inspection"],
        contactName: "Chris Bell",
        email: "chris.bell@example.com",
        phone: "613 555 0123",
      },
    }),
  ];
}

const SAMPLE_EVENTS = {
  "a0000000-0000-4000-8000-000000000001": [
    [
      "requested",
      null,
      "Request sent by Jamie Chen from your booking page.",
      -2,
    ],
    ["file_added", null, "Client added: Seller property disclosure", -1.9],
  ],
  "a0000000-0000-4000-8000-000000000003": [
    [
      "requested",
      null,
      "Request sent by Maria Rossi from your booking page.",
      -96,
    ],
    [
      "confirm",
      "preview",
      "Confirmed for today, 2:00 PM. Total CAD 475.00.",
      -90,
    ],
  ],
  "a0000000-0000-4000-8000-000000000005": [
    [
      "requested",
      null,
      "Request sent by Sofia Martins from your booking page.",
      -288,
    ],
    ["confirm", "preview", "Confirmed. Total CAD 450.00.", -280],
    ["start", "preview", "Inspection started.", -96],
    [
      "report_delivered",
      "preview",
      "Inspection completed. The private PDF report is ready.",
      -78,
    ],
  ],
};

// In-memory stand-in for the booking service (features/bookings/services).
export function previewBookingService(seed = sampleRequests()) {
  let rows = seed.map((r) => structuredClone(r));
  const events = {};
  let nextId = 1;
  for (const [id, list] of Object.entries(SAMPLE_EVENTS))
    events[id] = list.map(([action, actor_id, note, h]) => ({
      id: nextId++,
      request_id: id,
      action,
      actor_id,
      note,
      created_at: new Date(Date.now() + h * HOUR).toISOString(),
    }));
  const wait = (v) => new Promise((ok) => setTimeout(() => ok(v), 220));
  const save = (next, action, note = "") => {
    next = { ...next, version: next.version + 1 };
    rows = rows.map((r) => (r.id === next.id ? next : r));
    (events[next.id] ||= []).push({
      id: nextId++,
      request_id: next.id,
      action,
      actor_id: "preview",
      note,
      created_at: new Date().toISOString(),
    });
    return wait(structuredClone(next));
  };
  let published = true;
  return {
    preview: true,
    listing: () => wait({ published }),
    publish: (visible) => wait((published = !!visible)),
    list: () => wait(structuredClone(rows)),
    getRequest: (id) => wait(structuredClone(rows.find((r) => r.id === id))),
    events: (id) => wait(structuredClone(events[id] || [])),
    recentActivity: () =>
      wait(
        Object.values(events)
          .flat()
          .filter((e) => e.actor_id !== "preview")
          .map((e) => ({
            ...e,
            request: rows.find((r) => r.id === e.request_id),
          })),
      ),
    attachments: (id) =>
      wait(
        id === "a0000000-0000-4000-8000-000000000001"
          ? [
              {
                id: "f1",
                request_id: id,
                label: "Seller property disclosure",
                file_name: "disclosure.pdf",
                mime_type: "application/pdf",
                size_bytes: 284000,
                object_path: "preview/disclosure.pdf",
                created_at: new Date(Date.now() - 1.9 * HOUR).toISOString(),
              },
            ]
          : [],
      ),
    questions: () => wait([]),
    attachmentLink: () => wait("#preview"),
    reportLink: () => wait("#preview"),
    confirmGuest: (r, p, note = "") =>
      save(
        {
          ...r,
          status: "confirmed",
          starts_at: p.starts,
          ends_at: p.ends,
          price: p.price,
        },
        r.status === "confirmed" ? "reschedule" : "confirm",
        note,
      ),
    proposeGuest: (r, p, note = "") =>
      save(
        {
          ...r,
          status: "proposed",
          prior_status: r.status,
          proposed_by: r.inspector_id,
          proposal: {
            starts_at: p.starts,
            ends_at: p.ends,
            price: p.price,
            message: note,
            sent_at: new Date().toISOString(),
          },
        },
        "propose",
        note,
      ),
    answerGuest: (r, accepted, note = "") =>
      save(
        accepted
          ? {
              ...r,
              status: "confirmed",
              starts_at: r.proposal.starts_at,
              ends_at: r.proposal.ends_at,
              price: r.proposal.price,
              proposal: null,
              proposed_by: null,
              prior_status: null,
            }
          : {
              ...r,
              status: r.prior_status || "requested",
              proposal: null,
              proposed_by: null,
              prior_status: null,
            },
        accepted ? "guest_accepted" : "guest_declined",
        note,
      ),
    act: (r, action, note = "") =>
      save(
        {
          ...r,
          status:
            action === "decline"
              ? "declined"
              : action === "cancel"
                ? "cancelled"
                : action === "withdraw_proposal"
                  ? r.prior_status || "requested"
                  : r.status,
          ...(action === "withdraw_proposal"
            ? { proposal: null, proposed_by: null, prior_status: null }
            : {}),
        },
        action,
        note,
      ),
    startInspection: (r) =>
      save(
        { ...r, status: "in_progress", started_at: new Date().toISOString() },
        "start",
        "Inspection started.",
      ),
    uploadReport: (r) =>
      save(
        {
          ...r,
          status: "completed",
          report_path: "preview/report.pdf",
          report_delivered_at: new Date().toISOString(),
        },
        "report_delivered",
        "Report delivered.",
      ),
    uploadProfessionalReport: (r) =>
      save(
        {
          ...r,
          status: "completed",
          professional_report_path: "preview/pro.pdf",
          report_delivered_at: new Date().toISOString(),
        },
        "professional_report_delivered",
        "Professional report delivered.",
      ),
    shareGuestReport: () =>
      wait({
        basic: { expires: new Date(Date.now() + 7 * 24 * HOUR).toISOString() },
      }),
    removeReport: (r) =>
      save(
        { ...r, status: "in_progress", report_path: null },
        "report_removed",
      ),
    removeProfessionalReport: (r) =>
      save(
        { ...r, professional_report_path: null },
        "professional_report_removed",
      ),
  };
}
