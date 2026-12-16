// Run after: npm install --prefix .local-data/booking-test --no-save @electric-sql/pglite
// Suggest a new time (supabase/08-inspector-only.sql, section 4b): the inspector suggests another
// time and fee to a client without an account, the client gets an email and answers by phone or
// email, and the inspector records the answer (accepted books it and emails the client).
import { PGlite } from "../../.local-data/booking-test/node_modules/@electric-sql/pglite/dist/index.js";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
import {
  blankProfile,
  DAYS,
} from "../../src/features/inspector-profile/inspector-model.js";

const inspector = "00000000-0000-4000-8000-000000000002",
  other = "00000000-0000-4000-8000-000000000003",
  req = "00000000-0000-4000-8000-000000000020",
  req2 = "00000000-0000-4000-8000-000000000021";

async function setup() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth; create schema storage;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.user',true),'')::uuid$$;
 grant usage on schema public,auth,storage to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;
 create table auth.users(id uuid primary key,email text);
 create table public.profiles(id uuid primary key,full_name text,role text);
 create table public.inspector_profiles(user_id uuid primary key,data jsonb,status text);
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id bigint generated always as identity,bucket_id text,name text);
 alter table storage.objects enable row level security; grant select,insert on storage.objects to anon; grant select,insert,delete on storage.objects to authenticated; grant usage on sequence storage.objects_id_seq to anon,authenticated;
 create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;`);
  for (const file of [
    "01-bookings.sql",
    "03-report-numbers.sql",
    "04-professional-reports.sql",
    "05-client-review.sql",
    "06-email-alerts.sql",
    "07-inspector-reviews.sql",
    "08-inspector-only.sql",
    // Safe to run again.
    "08-inspector-only.sql",
  ])
    await db.exec(
      await readFile(
        new URL("../../supabase/" + file, import.meta.url),
        "utf8",
      ),
    );
  await db.query(
    "insert into profiles values($1,'Alex Morgan','inspector'),($2,'Sam Lee','inspector')",
    [inspector, other],
  );
  await db.query(
    "insert into auth.users values($1,'alex@example.com'),($2,'sam@example.com')",
    [inspector, other],
  );
  const profile = {
    ...blankProfile(),
    name: "Alex Morgan",
    country: "CA",
    city: "Toronto",
    province: "Ontario",
    services: ["Pre-purchase home inspection", "Radon measurement"],
    propertyTypes: ["Detached home", "Condominium"],
    phone: "PRIVATE",
    address: "PRIVATE",
    timezone: "America/Toronto",
    availability: "accepting",
    capacity: "5",
    buffer: "0",
    schedule: Object.fromEntries(
      DAYS.map((d) => [d, { enabled: true, start: "07:00", end: "20:00" }]),
    ),
  };
  await db.query(
    "insert into inspector_profiles values($1,$2,'complete'),($3,$4,'complete')",
    [
      inspector,
      JSON.stringify(profile),
      other,
      JSON.stringify({
        ...profile,
        name: "Sam Lee",
        country: "US",
        city: "Seattle",
        province: "Washington",
        timezone: "America/Los_Angeles",
      }),
    ],
  );
  await db.query(
    "insert into inspector_listings(user_id,published) values($1,true),($2,true)",
    [inspector, other],
  );
  return db;
}

const payload = (extra = {}) => ({
  address: "48 Maple Crescent",
  city: "Oakville",
  province: "Ontario",
  postal: "L6J 1A1",
  country: "CA",
  propertyType: "Detached home",
  services: ["Pre-purchase home inspection"],
  contactName: "Jamie Chen",
  email: "Jamie@Example.com",
  phone: "416 555 0101",
  notes: "Lockbox on the side door.",
  ...extra,
});

test("guest reschedule: suggest, email, accept or decline, slot checks", async () => {
  const db = await setup();
  try {
    async function as(who) {
      await db.exec("reset role");
      await db.query("select set_config('app.user',$1,false)", [who || ""]);
      await db.exec(who ? "set role authenticated" : "set role anon");
    }
    const owner = () => db.exec("reset role");
    const one = async (sql, params = []) =>
      Object.values((await db.query(sql, params)).rows[0])[0];
    const first = async (sql, params = []) =>
      (await db.query(sql, params)).rows[0];
    const row = async (id = req) => {
      await owner();
      return (
        await db.query("select * from inspection_requests where id=$1", [id])
      ).rows[0];
    };
    const day = (n, hour = 16) => {
      const d = new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
      return [
        `${d}T${String(hour).padStart(2, "0")}:00:00Z`,
        `${d}T${String(hour + 2).padStart(2, "0")}:00:00Z`,
      ];
    };
    const propose = async (id, when, price, note = "") => {
      const r = await row(id);
      await as(inspector);
      return first("select * from propose_guest_time($1,$2,$3,$4,$5,$6)", [
        id,
        r.version,
        when[0],
        when[1],
        price,
        note,
      ]);
    };
    const answer = async (id, accepted, note = "") => {
      const r = await row(id);
      await as(inspector);
      return first("select * from answer_guest_proposal($1,$2,$3,$4)", [
        id,
        r.version,
        accepted,
        note,
      ]);
    };
    const mails = async (kind) => {
      await owner();
      return (
        await db.query(
          "select a.recipient_id,a.email,a.payload,(email_alert_message(a,c))->>'subject' subject,(email_alert_message(a,c))->>'text' body from email_alerts a cross join email_alert_config c where a.kind=$1 order by a.created_at",
          [kind],
        )
      ).rows;
    };

    await owner();
    assert.equal(await one("select inspector_only_ready()"), "ready");
    await db.query(
      "insert into email_alert_config(site_url,from_address,mailing_address,contact_email) values('https://nidel.example','NIDEL <a@b.co>','1 Main St','hi@b.co')",
    );
    await as(null);
    const asked = day(4);
    await one("select create_guest_inspection_request($1,$2,$3,$4,$5)", [
      req,
      inspector,
      JSON.stringify(payload()),
      asked[0],
      asked[1],
    ]);

    // Only the inspector, and only with a time and fee.
    await as(other);
    await assert.rejects(
      one("select propose_guest_time($1,$2,$3,$4,$5,'')", [
        req,
        (await row()).version,
        ...day(5),
        500,
      ]),
      /Request unavailable/,
    );
    await assert.rejects(propose(req, day(5), null), /time and the total fee/);
    await assert.rejects(propose(req, day(-1), 500), /future/);

    // The inspector suggests Day 5 at $625 with a message.
    const offer = day(5, 18);
    let r = await propose(req, offer, 625, "I'm booked that morning.");
    assert.equal(r.status, "proposed");
    assert.equal(r.prior_status, "requested");
    assert.equal(r.proposed_by, inspector);
    assert.equal(r.proposal.price, 625);
    assert.equal(r.proposal.message, "I'm booked that morning.");
    assert.equal(
      Date.parse(r.starts_at),
      Date.parse(asked[0]),
      "asked time kept",
    );

    // The client gets a plain email with the new time, the fee, the message and how to answer.
    let [mail] = await mails("proposal");
    assert.equal(mail.recipient_id, null);
    assert.equal(mail.email, "jamie@example.com");
    assert.match(mail.subject, /Alex suggested a new time/);
    assert.match(mail.body, /\$625\.00 CAD/);
    assert.match(mail.body, /I'm booked that morning\./);
    assert.match(mail.body, /alex@example\.com/);
    assert.match(mail.body, /Suggested time: /);
    assert.doesNotMatch(mail.body, /NIDEL\. The appointment|null/i);

    // The client's private page shows the suggestion.
    await as(null);
    const page = await one("select guest_request($1)", [r.client_access_token]);
    assert.equal(page.status, "proposed");
    assert.equal(page.proposal.price, 625);
    assert.equal(page.proposal.inspectorEmail, "alex@example.com");
    assert.equal(page.proposal.message, "I'm booked that morning.");

    // The client said no: back to a new request, no email.
    r = await answer(req, false, "Called: needs a morning.");
    assert.equal(r.status, "requested");
    assert.equal(r.proposal, null);
    assert.equal(r.prior_status, null);
    await assert.rejects(answer(req, true), /no suggested time/);

    // Suggest again; this time the client accepts and it is booked.
    await propose(req, offer, 600);
    r = await answer(req, true, "Agreed by phone.");
    assert.equal(r.status, "confirmed");
    assert.equal(Date.parse(r.starts_at), Date.parse(offer[0]));
    assert.equal(Number(r.price), 600);
    const confirmed = await mails("confirmed");
    assert.equal(confirmed.length, 1);
    assert.equal(confirmed[0].recipient_id, null);
    assert.match(confirmed[0].body, /is confirmed for/);
    assert.match(confirmed[0].body, /\$600\.00 CAD/);
    await as(null);
    const booked = await one("select guest_request($1)", [
      r.client_access_token,
    ]);
    assert.equal(booked.status, "confirmed");
    assert.equal(booked.proposal, null);
    assert.ok(booked.confirmedAt);
    await owner();
    assert.deepEqual(
      (
        await db.query(
          "select action from inspection_events where request_id=$1 and action not in('requested','file_added') order by id",
          [req],
        )
      ).rows.map((e) => e.action),
      ["propose", "guest_declined", "propose", "guest_accepted"],
    );

    // A booked inspection: suggesting a new time keeps the old slot; declined goes back to booked.
    r = await propose(req, day(6), 600);
    assert.equal(r.prior_status, "confirmed");
    r = await answer(req, false);
    assert.equal(r.status, "confirmed");
    assert.equal(Date.parse(r.starts_at), Date.parse(offer[0]));

    // While a suggestion waits, the time can be taken by another booking: accepting then fails.
    await propose(req, day(7), 600);
    await as(null);
    await one("select create_guest_inspection_request($1,$2,$3,$4,$5)", [
      req2,
      inspector,
      JSON.stringify(
        payload({ email: "pat@example.com", contactName: "Pat Doe" }),
      ),
      ...day(7),
    ]);
    const r2 = await row(req2);
    await as(inspector);
    await one("select confirm_guest_inspection($1,$2,$3,$4,500,'')", [
      req2,
      r2.version,
      r2.starts_at,
      r2.ends_at,
    ]);
    await assert.rejects(answer(req, true), /overlaps/);
  } finally {
    await db.close();
  }
});
