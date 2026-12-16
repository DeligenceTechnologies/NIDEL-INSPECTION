/*
SAMPLE BOOKING (localhost only): what "Fill sample data" puts in the booking form.
A believable client, a real-looking address in the inspector's country and region,
access notes, and real listing photos (see listingPhotos in
inspection-report/dev/test-data.js). Each click picks a different client and address,
so practice runs don't all look the same.
Emails use example.com and phones use 555-01xx, so nothing reaches a real person.
*/
const CA_ADDRESSES = [
  {
    province: "Ontario",
    address: "148 Glenwood Crescent",
    city: "Toronto",
    postal: "M4B 1J9",
    area: "416",
  },
  {
    province: "Ontario",
    address: "62 Cedarbrae Drive",
    city: "Ottawa",
    postal: "K2G 3V1",
    area: "613",
  },
  {
    province: "Ontario",
    address: "19 Maplewood Avenue",
    city: "Hamilton",
    postal: "L8M 1W7",
    area: "905",
  },
  {
    province: "British Columbia",
    address: "3271 West 34th Avenue",
    city: "Vancouver",
    postal: "V6N 2K7",
    area: "604",
  },
  {
    province: "Alberta",
    address: "112 Edgeview Drive NW",
    city: "Calgary",
    postal: "T3A 4W9",
    area: "403",
  },
  {
    province: "Quebec",
    address: "4520 Rue Garnier",
    city: "Montréal",
    postal: "H2J 3S6",
    area: "514",
  },
  {
    province: "Nova Scotia",
    address: "27 Inglis Street",
    city: "Halifax",
    postal: "B3H 1J8",
    area: "902",
  },
  {
    province: "Manitoba",
    address: "85 Ash Street",
    city: "Winnipeg",
    postal: "R3N 0P2",
    area: "204",
  },
];
const US_ADDRESSES = [
  {
    province: "New York",
    address: "62 Linden Street",
    city: "Rochester",
    postal: "14620",
    area: "585",
  },
  {
    province: "Texas",
    address: "4108 Avenue F",
    city: "Austin",
    postal: "78751",
    area: "512",
  },
  {
    province: "California",
    address: "1842 Oak Knoll Drive",
    city: "San Jose",
    postal: "95125",
    area: "408",
  },
  {
    province: "Washington",
    address: "2215 NE 85th Street",
    city: "Seattle",
    postal: "98115",
    area: "206",
  },
  {
    province: "Florida",
    address: "731 Palm Avenue",
    city: "Tampa",
    postal: "33605",
    area: "813",
  },
  {
    province: "Illinois",
    address: "5317 N Wayne Avenue",
    city: "Chicago",
    postal: "60640",
    area: "773",
  },
  {
    province: "Michigan",
    address: "1408 Pontiac Trail",
    city: "Ann Arbor",
    postal: "48105",
    area: "734",
  },
];
const CLIENTS = [
  "Emily Tremblay",
  "Daniel Okafor",
  "Priya Nair",
  "Marc Gagnon",
  "Sarah Mitchell",
  "Jason Whitfield",
  "Aisha Rahman",
  "Lucas Fernandes",
];
const ROLES = ["Home buyer", "Home buyer", "Home owner", "Seller"];
const NOTES = [
  "Conditional offer accepted; the inspection condition ends in 7 days. Lockbox on the side door, code 4821. The seller's dog will be out during the visit. Please look closely at the roof (about 18 years old) and the basement, where the listing mentions an old leak.",
  "We close in three weeks. The listing agent will meet you there and open up. Street parking only. The furnace was replaced in 2019 but the water heater looks original. Photos from the listing are attached.",
  "Vacant house, power and water are on. Lockbox code 1937 on the front railing. My partner and I would like to join for the last hour. Concerned about a crack we saw in the garage floor and a soft spot on the back deck.",
];

const pick = (list) => list[Math.floor(Math.random() * list.length)];

// The client's details, for the inspector's country and (if it matches) region.
export function sampleDetails(profile, current) {
  const country = profile?.country === "US" ? "US" : "CA";
  const places = country === "US" ? US_ADDRESSES : CA_ADDRESSES;
  const local = places.filter((p) => p.province === profile?.province);
  const place = pick(local.length ? local : places);
  const name = pick(CLIENTS);
  const services = profile?.services || [];
  const types = profile?.propertyTypes || [];
  return {
    country,
    province: place.province,
    address: place.address,
    city: place.city,
    postal: place.postal,
    services: services.slice(0, Math.min(2, services.length)),
    propertyType:
      types.find((t) => /detached/i.test(t)) ||
      types[0] ||
      current?.propertyType ||
      "",
    area: String(1400 + Math.floor(Math.random() * 14) * 100),
    unit: current?.unit || "sq ft",
    contactName: name,
    email: name.toLowerCase().replace(/\s+/g, ".") + "@example.com",
    phone: `(${place.area}) 555-01${String(10 + Math.floor(Math.random() * 90))}`,
    clientRole: pick(ROLES),
    notes: pick(NOTES),
  };
}

const addDays = (date, n) => {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// The first open day from the inspector's calendar (this month and the next two),
// at least two days away. Without a calendar: the next working day in the schedule.
export async function sampleDay({ api, id, timezone, schedule, weekdays }) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const earliest = addDays(today, 2);
  for (let i = 0; i < 3; i++) {
    const first = new Date(today.slice(0, 7) + "-01T12:00:00Z");
    first.setUTCMonth(first.getUTCMonth() + i);
    try {
      const rows = await api.calendar(id, first.toISOString().slice(0, 10));
      const open = (rows || [])
        .filter((r) => ["available", "limited"].includes(r.status))
        .map((r) => r.day)
        .filter((day) => day >= earliest)
        .sort();
      if (open.length) return open[0];
    } catch {
      break;
    }
  }
  for (let n = 2; n < 30; n++) {
    const day = addDays(today, n);
    const weekday = weekdays[new Date(day + "T12:00:00Z").getUTCDay()];
    if (!schedule || schedule[weekday]?.enabled) return day;
  }
  return addDays(today, 3);
}
