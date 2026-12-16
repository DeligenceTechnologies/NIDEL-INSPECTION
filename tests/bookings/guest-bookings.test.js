// Run after: npm install --prefix .local-data/booking-test --no-save @electric-sql/pglite
// Inspector-only bookings (supabase/08-inspector-only.sql): anyone with the profile link can send a
// request without an account (Canada or the USA), attach files for 2 hours, the inspector confirms
// the time and fee directly, the client follows everything from a private page and by email, gets a
// 7-day report link, and can rate the inspector.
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
  req2 = "00000000-0000-4000-8000-000000000021",
  att = "00000000-0000-4000-8000-000000000030";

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

// 10:00-13:00 in Toronto, `days` days from now (always in winter time is not needed: the
// schedule is open 07:00-20:00 local).
function slot(days) {
  const d = new Date(Date.now() + days * 86400000);
  const date = d.toISOString().slice(0, 10);
  return [date + "T16:00:00Z", date + "T18:00:00Z"];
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

test("guest bookings: request, files, confirm, private page, report link, review, emails", async () => {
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
    const send = (id, who, body, when) =>
      one("select create_guest_inspection_request($1,$2,$3,$4,$5)", [
        id,
        who,
        JSON.stringify(body),
        when[0],
        when[1],
      ]);
    const fails = (promise, pattern) => assert.rejects(promise, pattern);
    const alerts = async () => {
      await owner();
      return (
        await db.query(
          "select kind,recipient_id,email,payload from email_alerts order by created_at,kind",
        )
      ).rows;
    };
    const row = async (id = req) => {
      await owner();
      return (
        await db.query("select * from inspection_requests where id=$1", [id])
      ).rows[0];
    };

    await owner();
    assert.equal(await one("select inspector_only_ready()"), "ready");

    // Anyone (no login) sends a request from the profile link.
    await as(null);
    const when = slot(4);
    const sent = await send(req, inspector, payload(), when);
    assert.equal(sent.id, req);
    assert.equal(sent.currency, "CAD");
    assert.equal(sent.timezone, "America/Toronto");
    assert.match(sent.uploadToken, /^[0-9a-f-]{36}$/);
    // The same request sent again (lost connection) gives the same answer.
    assert.deepEqual(await send(req, inspector, payload(), when), sent);
    let r = await row();
    assert.equal(r.client_id, null);
    assert.equal(r.client_email, "jamie@example.com");
    assert.equal(r.client_name, "Jamie Chen");
    assert.equal(r.status, "requested");
    assert.equal(sent.token, r.client_access_token);
    let got = await alerts();
    assert.deepEqual(
      got.map((a) => [
        a.kind,
        a.recipient_id === inspector ? "inspector" : a.recipient_id,
      ]),
      [
        ["request_new", "inspector"],
        ["request_sent", null],
      ],
    );
    const guestMail = got.find((a) => a.kind === "request_sent");
    assert.equal(guestMail.email, "jamie@example.com");
    assert.equal(guestMail.payload.path, "/r/" + r.client_access_token);
    assert.equal(guestMail.payload.guest, true);
    assert.equal(got[0].payload.clientGuest, true);

    // Nobody without the token can read requests.
    await as(null);
    await fails(
      db.query("select * from inspection_requests"),
      /permission denied/,
    );

    // Checks on the form, in plain words.
    await fails(
      send(req2, inspector, payload({ email: "nope" }), slot(5)),
      /valid email/,
    );
    await fails(
      send(req2, inspector, payload({ postal: "12345" }), slot(5)),
      /postal code/,
    );
    await fails(
      send(
        req2,
        inspector,
        payload({ country: "US", province: "Texas" }),
        slot(5),
      ),
      /ZIP/,
    );
    await fails(
      send(req2, inspector, payload({ services: ["Septic system"] }), slot(5)),
      /doesn't offer/,
    );
    await fails(
      send(req2, inspector, payload({ propertyType: "Office" }), slot(5)),
      /type of property/,
    );
    await fails(
      send(req2, inspector, payload(), when),
      /already asked for this time/,
    );
    // A US inspector, a US property, prices in USD.
    const us = await send(
      "00000000-0000-4000-8000-000000000040",
      other,
      payload({
        country: "US",
        province: "Washington",
        city: "Seattle",
        postal: "98101",
      }),
      slot(6),
    );
    assert.equal(us.currency, "USD");
    assert.equal(us.timezone, "America/Los_Angeles");
    // The inspector can't book themselves.
    await as(inspector);
    await fails(
      send(req2, inspector, payload(), slot(5)),
      /your own booking page/,
    );
    // At most 5 requests a day from one email to one inspector.
    await as(null);
    for (let i = 0; i < 4; i++)
      await send(
        `00000000-0000-4000-8000-00000000005${i}`,
        inspector,
        payload(),
        slot(7 + i),
      );
    await fails(
      send(req2, inspector, payload(), slot(12)),
      /several requests today/,
    );

    // Files: upload with the token, then register them.
    const path = `${req}/${sent.uploadToken}/${att}.pdf`;
    await as(null);
    await db.query(
      "insert into storage.objects(bucket_id,name) values('inspection-attachments',$1)",
      [path],
    );
    await fails(
      db.query(
        "insert into storage.objects(bucket_id,name) values('inspection-attachments',$1)",
        [`${req}/00000000-0000-4000-8000-000000000999/${att}.pdf`],
      ),
      /row-level security/,
    );
    const added = await one(
      "select add_guest_attachment($1,$2,$3,$4,$5,$6,$7,$8)",
      [
        req,
        sent.uploadToken,
        att,
        path,
        "Seller disclosure",
        "disclosure.pdf",
        "application/pdf",
        2048,
      ],
    );
    assert.equal(added.label, "Seller disclosure");
    await fails(
      one("select add_guest_attachment($1,$2,$3,$4,$5,$6,$7,$8)", [
        req,
        "00000000-0000-4000-8000-000000000999",
        att,
        path,
        "x",
        "x.pdf",
        "application/pdf",
        1,
      ]),
      /no longer accepts files/,
    );

    // The inspector sees the request and confirms the time and fee directly.
    await as(inspector);
    const mine = (
      await db.query(
        "select id,client_email from inspection_requests where id=$1",
        [req],
      )
    ).rows;
    assert.equal(mine[0].client_email, "jamie@example.com");
    // The notification bell's query: steps by the client (no person) are included.
    const bell = (
      await db.query(
        "select action from inspection_events where request_id=$1 and (actor_id is null or actor_id<>$2) order by id",
        [req, inspector],
      )
    ).rows.map((e) => e.action);
    assert.deepEqual(bell, ["requested", "file_added"]);
    r = await row();
    await as(other);
    await fails(
      one("select confirm_guest_inspection($1,$2,$3,$4,$5)", [
        req,
        r.version,
        when[0],
        when[1],
        450,
      ]),
      /unavailable/,
    );
    await as(inspector);
    await fails(
      one("select confirm_guest_inspection($1,$2,$3,$4,$5)", [
        req,
        r.version,
        when[0],
        when[1],
        -1,
      ]),
      /total fee/,
    );
    const confirm = async (...args) =>
      (
        await db.query(
          `select * from confirm_guest_inspection(${args.map((_, i) => "$" + (i + 1)).join(",")})`,
          args,
        )
      ).rows[0];
    let confirmed = await confirm(
      req,
      r.version,
      when[0],
      when[1],
      450,
      "See you there.",
    );
    assert.equal(confirmed.status, "confirmed");
    assert.equal(Number(confirmed.price), 450);
    await owner();
    const confirmEvent = (
      await db.query(
        "select actor_id,note from inspection_events where request_id=$1 and action='confirm'",
        [req],
      )
    ).rows[0];
    assert.equal(confirmEvent.actor_id, inspector);
    assert.match(
      confirmEvent.note,
      /^Confirmed for .*Total CAD 450\.00\. See you there\.$/,
    );
    got = (await alerts()).filter((a) => a.kind === "confirmed");
    assert.equal(got.length, 1);
    assert.equal(got[0].recipient_id, null);
    assert.equal(got[0].payload.currency, "CAD");
    // A new time later: "rescheduled".
    const later = slot(9);
    r = await row();
    await as(inspector);
    confirmed = await confirm(req, r.version, later[0], later[1], 475);
    assert.equal(
      confirmed.starts_at.toISOString(),
      new Date(later[0]).toISOString(),
    );
    assert.ok(
      (await alerts()).some(
        (a) => a.kind === "rescheduled" && a.recipient_id === null,
      ),
    );

    // The client's private page, with the token only.
    await as(null);
    let page = await one("select guest_request($1)", [sent.token]);
    assert.equal(page.status, "confirmed");
    assert.equal(page.inspectorName, "Alex Morgan");
    assert.equal(Number(page.price), 475);
    assert.equal(page.currency, "CAD");
    assert.ok(page.confirmedAt);
    assert.equal(page.reportAt, null);
    assert.deepEqual(page.reports, {});
    assert.equal(page.canReview, false);
    await fails(
      one("select guest_request($1)", ["00000000-0000-4000-8000-000000000999"]),
      /doesn't work/,
    );
    await fails(
      one("select save_guest_review($1,5,'')", [sent.token]),
      /after you get the report/,
    );

    // Report delivered (as 04 does it), then a 7-day download link from the inspector's browser.
    await owner();
    await db.query(
      "update inspection_requests set status='completed',report_path=$2,version=version+1 where id=$1",
      [req, `${req}/report.pdf`],
    );
    await db.query(
      "insert into inspection_events(request_id,actor_id,action,note) values($1,$2,'report_delivered','Report delivered.')",
      [req, inspector],
    );
    r = await row();
    assert.ok(r.report_delivered_at);
    const ready = (await alerts()).find((a) => a.kind === "report_ready");
    assert.equal(ready.recipient_id, null);
    const link = `https://x.supabase.co/storage/v1/object/sign/inspection-reports/${req}/report.pdf?token=abc`;
    const week = new Date(Date.now() + 7 * 86400000).toISOString();
    await as(other);
    await fails(
      one("select share_guest_report($1,'basic',$2,$3)", [req, link, week]),
      /unavailable/,
    );
    await as(inspector);
    await fails(
      one("select share_guest_report($1,'basic',$2,$3)", [
        req,
        "https://evil.example/x",
        week,
      ]),
      /not a download link/,
    );
    await fails(
      one("select share_guest_report($1,'basic',$2,$3)", [
        req,
        link,
        new Date(Date.now() + 30 * 86400000).toISOString(),
      ]),
      /7 days/,
    );
    await fails(
      one("select share_guest_report($1,'professional',$2,$3)", [
        req,
        link,
        week,
      ]),
      /not delivered/,
    );
    const shared = await one("select share_guest_report($1,'basic',$2,$3)", [
      req,
      link,
      week,
    ]);
    assert.deepEqual(Object.keys(shared), ["basic"]);
    await as(null);
    page = await one("select guest_request($1)", [sent.token]);
    assert.equal(page.status, "completed");
    assert.equal(page.reports.basic.url, link);
    assert.equal(page.reportsExpired, false);
    assert.equal(page.canReview, true);
    // An expired link is not shown; the page says so.
    await owner();
    await db.query(
      "update inspection_requests set client_report_links=jsonb_set(client_report_links,'{basic,expires}',to_jsonb(now()-interval '1 minute')) where id=$1",
      [req],
    );
    await as(null);
    page = await one("select guest_request($1)", [sent.token]);
    assert.deepEqual(page.reports, {});
    assert.equal(page.reportsExpired, true);
    // Sending a new link again emails the client.
    await as(inspector);
    await one("select share_guest_report($1,'basic',$2,$3,true)", [
      req,
      link,
      week,
    ]);
    assert.equal(
      (await alerts()).filter((a) => a.kind === "report_ready").length,
      2,
    );
    // A replaced report drops the old link.
    await owner();
    await db.query(
      "update inspection_requests set report_path=$2 where id=$1",
      [req, `${req}/report-2.pdf`],
    );
    assert.deepEqual((await row()).client_report_links, {});

    // Two days after the report: one email asking for a rating (only once).
    await owner();
    await db.query(
      "update inspection_requests set report_delivered_at=now()-interval '50 hours' where id=$1",
      [req],
    );
    await db.exec("select queue_email_reminders(now())");
    await db.exec("select queue_email_reminders(now())");
    const asks = (await alerts()).filter((a) => a.kind === "review_request");
    assert.equal(asks.length, 1);
    assert.equal(asks[0].payload.path, "/r/" + sent.token);

    // The client rates the inspector from the private page.
    await as(null);
    await fails(
      one("select save_guest_review($1,9,'')", [sent.token]),
      /1 to 5 stars/,
    );
    let review = await one("select save_guest_review($1,5,$2)", [
      sent.token,
      "Thorough and clear.",
    ]);
    assert.equal(review.rating, 5);
    review = await one("select save_guest_review($1,4,$2)", [
      sent.token,
      "Thorough and clear.",
    ]);
    assert.equal(review.rating, 4);
    await owner();
    const saved = (
      await db.query("select * from inspector_reviews where request_id=$1", [
        req,
      ])
    ).rows[0];
    assert.equal(saved.client_id, null);
    assert.equal(saved.reviewer_name, "Jamie C.");
    assert.equal(saved.reviewer_city, "Oakville");
    assert.ok(
      (await alerts()).some(
        (a) => a.kind === "review_new" && a.recipient_id === inspector,
      ),
    );
    await as(null);
    page = await one("select guest_request($1)", [sent.token]);
    assert.equal(page.review.rating, 4);

    // The turn-off link in the client's emails works without an account.
    await as(null);
    const settings = await one("select email_alerts_by_link($1)", [sent.token]);
    assert.equal(settings.guest, true);
    assert.equal(settings.reports, true);
    const off = await one("select turn_off_email_alerts($1,'reports')", [
      sent.token,
    ]);
    assert.equal(off.reports, false);
    await owner();
    await db.query(
      "insert into inspection_events(request_id,actor_id,action,note) values($1,$2,'report_replaced','Replaced.')",
      [req, inspector],
    );
    assert.equal(
      (await alerts()).filter((a) => a.kind === "report_updated").length,
      0,
    );

    // Every kind of email renders, for clients without an account and for inspectors.
    await owner();
    await db.query(
      "insert into email_alert_config(site_url,from_address,mailing_address,contact_email) values('https://nidel.example','NIDEL <a@b.co>','1 Main St','hi@b.co')",
    );
    const rendered = (
      await db.query(
        "select a.kind,(email_alert_message(a,c))->>'subject' subject,(email_alert_message(a,c))->>'html' html,(email_alert_message(a,c))->>'text' body from email_alerts a, email_alert_config c",
      )
    ).rows;
    assert.ok(rendered.length >= 8);
    for (const m of rendered) {
      assert.ok(m.subject, m.kind + " has a subject");
      assert.ok(!/null/i.test(m.subject), m.kind + " subject: " + m.subject);
      assert.match(m.html, /NIDEL <span[^>]*>Inspect/);
    }
    const confirmedMail = rendered.find((m) => m.kind === "confirmed");
    assert.match(confirmedMail.body, /Total fee: \$450\.00 CAD/);
    assert.match(confirmedMail.body, /https:\/\/nidel\.example\/r\//);
    assert.match(confirmedMail.body, /contact Alex Morgan directly/);
    const reviewMail = rendered.find((m) => m.kind === "review_request");
    assert.match(reviewMail.body, /\/r\/[0-9a-f-]{36}#review/);
  } finally {
    await db.close();
  }
});
