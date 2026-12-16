-- NIDEL Inspect: inspector-only bookings, Canada and the USA (December 2026).
-- Run after 01 to 07, in the Supabase SQL Editor. Safe to run again.
-- If you ever run 06-email-alerts.sql or 07-inspector-reviews.sql again, run this file again afterwards
-- (it replaces some of their functions).
--
-- Nothing is deleted. Client accounts and their inspections stay exactly as they are.
--
-- What this adds:
--   1. Anyone with an inspector's profile link can send a request WITHOUT an account
--      (create_guest_inspection_request). Their name, email and phone are saved with the request.
--   2. They can attach up to 20 files during the 2 hours after sending (add_guest_attachment).
--   3. The inspector confirms the time and the fee directly (confirm_guest_inspection). The client
--      does not have to approve it; they get an email.
--   4. Every update reaches the client by email. Each email links to the client's private page
--      (/r/<token>): the stages, the report download (a link that works for 7 days) and the review form.
--   5. Two days after the report, the client gets one email asking them to rate the inspector.
--   6. Canada and the USA: country, province or state, postal or ZIP code, CAD or USD.
--
-- Limits that protect inspectors (no login, no captcha):
--   * one email address can send 5 requests to the same inspector per day;
--   * an inspector receives at most 30 requests per hour from the booking page.
--
-- Check after running:
--   select public.inspector_only_ready();   -- should say 'ready'

begin;

-- ---------------------------------------------------------------------------------------------
-- 1. Requests without a client account
-- ---------------------------------------------------------------------------------------------
alter table public.inspection_requests alter column client_id drop not null;
alter table public.inspection_requests add column if not exists client_email text;
alter table public.inspection_requests add column if not exists client_access_token uuid;
update public.inspection_requests set client_access_token=gen_random_uuid() where client_access_token is null;
alter table public.inspection_requests alter column client_access_token set default gen_random_uuid();
alter table public.inspection_requests alter column client_access_token set not null;
create unique index if not exists inspection_requests_access_token on public.inspection_requests(client_access_token);
-- Files can be added for 2 hours after a request is sent, with this token.
alter table public.inspection_requests add column if not exists upload_token uuid;
alter table public.inspection_requests add column if not exists currency text not null default 'CAD';
alter table public.inspection_requests drop constraint if exists inspection_requests_currency_check;
alter table public.inspection_requests add constraint inspection_requests_currency_check check (currency in ('CAD','USD'));
-- Email groups the client turned off with the link in an email (bookings, reports, reminders).
alter table public.inspection_requests add column if not exists client_alerts_off text[] not null default '{}';
alter table public.inspection_requests add column if not exists report_delivered_at timestamptz;
-- {"basic":{"url":...,"expires":...},"professional":{...}}: 7-day download links for the client.
alter table public.inspection_requests add column if not exists client_report_links jsonb not null default '{}';
alter table public.inspection_requests drop constraint if exists inspection_requests_guest_email;
alter table public.inspection_requests add constraint inspection_requests_guest_email
  check (client_id is not null or (client_email is not null and client_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'));
create index if not exists inspection_requests_guest on public.inspection_requests(inspector_id, client_email, created_at desc) where client_id is null;
-- A step done by a client without an account has no person behind it.
alter table public.inspection_events alter column actor_id drop not null;
alter table public.inspector_reviews alter column client_id drop not null;

-- When a report is delivered, replaced or removed: remember when, and drop old download links.
create or replace function public.guest_report_changes() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.report_path is distinct from old.report_path then new.client_report_links:=new.client_report_links-'basic'; end if;
 if new.professional_report_path is distinct from old.professional_report_path then
   new.client_report_links:=new.client_report_links-'professional';
 end if;
 if new.status='completed' and (old.status is distinct from 'completed'
   or new.report_path is distinct from old.report_path
   or new.professional_report_path is distinct from old.professional_report_path) then
   new.report_delivered_at:=now();
 end if;
 return new;
end $$;
drop trigger if exists inspection_requests_guest_reports on public.inspection_requests;
create trigger inspection_requests_guest_reports before update on public.inspection_requests
 for each row execute function public.guest_report_changes();

-- ---------------------------------------------------------------------------------------------
-- 2. Canada and the USA
-- ---------------------------------------------------------------------------------------------
create or replace function public.nidel_region_ok(country text, region text) returns boolean
language sql immutable set search_path='' as $$
 select case country
  when 'CA' then coalesce(region,'') = any(array['Alberta','British Columbia','Manitoba','New Brunswick',
    'Newfoundland and Labrador','Northwest Territories','Nova Scotia','Nunavut','Ontario','Prince Edward Island',
    'Quebec','Saskatchewan','Yukon'])
  when 'US' then coalesce(region,'') = any(array['Alabama','Alaska','Arizona','Arkansas','California','Colorado',
    'Connecticut','Delaware','District of Columbia','Florida','Georgia','Hawaii','Idaho','Illinois','Indiana','Iowa',
    'Kansas','Kentucky','Louisiana','Maine','Maryland','Massachusetts','Michigan','Minnesota','Mississippi','Missouri',
    'Montana','Nebraska','Nevada','New Hampshire','New Jersey','New Mexico','New York','North Carolina','North Dakota',
    'Ohio','Oklahoma','Oregon','Pennsylvania','Rhode Island','South Carolina','South Dakota','Tennessee','Texas','Utah',
    'Vermont','Virginia','Washington','West Virginia','Wisconsin','Wyoming'])
  else false end;
$$;
create or replace function public.nidel_postal_ok(country text, postal text) returns boolean
language sql immutable set search_path='' as $$
 select case country
  when 'CA' then upper(trim(coalesce(postal,''))) ~ '^[ABCEGHJ-NPRSTVXY][0-9][ABCEGHJ-NPRSTV-Z] ?[0-9][ABCEGHJ-NPRSTV-Z][0-9]$'
  when 'US' then trim(coalesce(postal,'')) ~ '^[0-9]{5}(-[0-9]{4})?$'
  else false end;
$$;
-- The currency an inspector charges in: USD for inspectors in the USA, CAD otherwise.
create or replace function public.nidel_currency(profile jsonb) returns text
language sql immutable set search_path='' as $$
 select case when coalesce(profile->>'country','CA')='US' then 'USD' else 'CAD' end;
$$;
revoke all on function public.nidel_region_ok(text,text) from public;
revoke all on function public.nidel_postal_ok(text,text) from public;
revoke all on function public.nidel_currency(jsonb) from public;
grant execute on function public.nidel_region_ok(text,text) to anon,authenticated;
grant execute on function public.nidel_postal_ok(text,text) to anon,authenticated;
grant execute on function public.nidel_currency(jsonb) to anon,authenticated;

-- The public profile also says which country the inspector works in (for prices and addresses).
create or replace function public.inspector_directory(profile_id uuid default null, province_filter text default null)
returns table(id uuid, profile jsonb)
language sql stable security definer set search_path='' as $$
 select p.user_id, jsonb_build_object(
 'photoPath',to_jsonb(l.photo_path),'name',p.data->'name','company',p.data->'company','bio',p.data->'bio',
 'city',p.data->'city','province',p.data->'province','country',coalesce(p.data->'country','"CA"'::jsonb),
 'languages',p.data->'languages',
 'services',p.data->'services','propertyTypes',p.data->'propertyTypes',
 'experience',p.data->'experience','years',p.data->'years','serviceAreas',p.data->'serviceAreas',
 'pricing',p.data->'pricing','turnaround',p.data->'turnaround','availability',p.data->'availability',
 'schedule',p.data->'schedule','timezone',p.data->'timezone',
 'licenceStatus',p.data->'licenceStatus','insuranceStatus',p.data->'insuranceStatus',
 'blockedDates',coalesce((select jsonb_agg(jsonb_build_object('from',x->'from','to',x->'to')) from jsonb_array_elements(coalesce(p.data->'blockedDates','[]')) x),'[]'::jsonb)
 ) from public.inspector_profiles p join public.inspector_listings l on l.user_id=p.user_id
 join public.profiles a on a.id=p.user_id and a.role='inspector'
 where l.published and p.status='complete'
 and (profile_id is null or p.user_id=profile_id)
 and (province_filter is null or p.data->>'province'=province_filter)
 and (profile_id is not null or auth.uid() is not null)
 order by p.user_id limit 500;
$$;
revoke all on function public.inspector_directory(uuid,text) from public;
grant execute on function public.inspector_directory(uuid,text) to anon,authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Sending a request from the booking page (no login)
-- ---------------------------------------------------------------------------------------------
create or replace function public.create_guest_inspection_request(request uuid, inspector uuid, payload jsonb, beginning timestamptz, ending timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 d jsonb; r public.inspection_requests; wanted jsonb;
 v_email text; v_name text; v_zone text; v_country text; v_first text;
begin
 if request is null or inspector is null then raise exception 'Choose an inspector first'; end if;
 if payload is null or jsonb_typeof(payload)<>'object' or octet_length(payload::text)>16000 then raise exception 'Check the request details and try again'; end if;
 v_email:=lower(trim(coalesce(payload->>'email','')));
 v_name:=trim(coalesce(payload->>'contactName',''));
 -- The same request sent again (for example after a lost connection) gives the same answer.
 select * into r from public.inspection_requests x where x.id=request;
 if found then
   if r.client_id is null and r.inspector_id=inspector and r.client_email=v_email and r.details=payload and r.starts_at=beginning then
     return jsonb_build_object('id',r.id,'token',r.client_access_token,'timezone',r.timezone,'currency',r.currency,
       'uploadToken',case when r.created_at>now()-interval '2 hours' then r.upload_token end);
   end if;
   raise exception 'This request was already sent. Refresh the page to send a new one';
 end if;
 select p.data into d from public.inspector_profiles p
  join public.inspector_listings l on l.user_id=p.user_id
  join public.profiles a on a.id=p.user_id and a.role='inspector'
  where p.user_id=inspector and p.status='complete' and l.published;
 if d is null then raise exception 'This inspector is not taking online bookings right now'; end if;
 v_first:=split_part(trim(coalesce(d->>'name','The inspector')),' ',1);
 if auth.uid() is not distinct from inspector then raise exception 'This is your own booking page. Share it with your clients'; end if;
 -- Property
 if length(trim(coalesce(payload->>'address','')))<5 then raise exception 'Enter the property''s street address'; end if;
 if length(trim(coalesce(payload->>'city','')))<2 then raise exception 'Enter the city'; end if;
 v_country:=coalesce(nullif(payload->>'country',''),'CA');
 if not public.nidel_region_ok(v_country,payload->>'province') then
   raise exception '%',case when v_country='US' then 'Choose the state' else 'Choose the province or territory' end;
 end if;
 if not public.nidel_postal_ok(v_country,payload->>'postal') then
   raise exception '%',case when v_country='US' then 'Enter a 5-digit ZIP code' else 'Enter a postal code like M5V 2T6' end;
 end if;
 -- What
 wanted:=coalesce(payload->'services',jsonb_build_array(payload->>'service'));
 if jsonb_typeof(wanted)<>'array' or jsonb_array_length(wanted)=0 or jsonb_array_length(wanted)>20 then raise exception 'Choose at least one inspection'; end if;
 if exists(select 1 from jsonb_array_elements_text(wanted) s where s is null or not coalesce((d->'services') ? s,false)) then
   raise exception '% doesn''t offer one of the inspections you chose',v_first;
 end if;
 if not coalesce((d->'propertyTypes') ? (payload->>'propertyType'),false) then raise exception '% doesn''t inspect this type of property',v_first; end if;
 -- Who
 if length(v_name)<2 or length(v_name)>120 then raise exception 'Enter your name'; end if;
 if length(v_email)>254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'Enter a valid email address'; end if;
 if length(regexp_replace(coalesce(payload->>'phone',''),'\D','','g')) not between 10 and 15 then raise exception 'Enter a phone number with the area code'; end if;
 -- When (in the inspector's time zone)
 v_zone:=coalesce(nullif(d->>'timezone',''),'America/Toronto');
 if coalesce(payload->>'deadline','')<>'' then
   if payload->>'deadline' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Check the deadline date'; end if;
   if (ending at time zone v_zone)::date>(payload->>'deadline')::date then raise exception 'Choose a time before your deadline'; end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(inspector::text,0));
 if (select count(*) from public.inspection_requests x where x.inspector_id=inspector and x.client_id is null
     and x.client_email=v_email and x.created_at>now()-interval '1 day')>=5 then
   raise exception 'You''ve sent several requests today. % will reply by email',v_first;
 end if;
 if (select count(*) from public.inspection_requests x where x.inspector_id=inspector and x.client_id is null
     and x.created_at>now()-interval '1 hour')>=30 then
   raise exception '% is getting a lot of requests right now. Please try again in an hour',v_first;
 end if;
 if exists(select 1 from public.inspection_requests x where x.inspector_id=inspector and x.client_email=v_email
     and x.starts_at=beginning and x.status not in('cancelled','declined','completed')) then
   raise exception 'You already asked for this time. % will reply by email',v_first;
 end if;
 perform public.check_inspection_slot(inspector,beginning,ending,request);
 insert into public.inspection_requests(id,client_id,client_email,inspector_id,client_name,inspector_name,details,
   starts_at,ends_at,timezone,currency,upload_token)
 values(request,null,v_email,inspector,v_name,coalesce(nullif(trim(d->>'name'),''),'Inspector'),payload,
   beginning,ending,v_zone,public.nidel_currency(d),gen_random_uuid())
 returning * into r;
 insert into public.inspection_events(request_id,actor_id,action,note)
 values(r.id,null,'requested','Request sent by '||v_name||' from your booking page.');
 return jsonb_build_object('id',r.id,'token',r.client_access_token,'timezone',r.timezone,'currency',r.currency,'uploadToken',r.upload_token);
end $$;
revoke all on function public.create_guest_inspection_request(uuid,uuid,jsonb,timestamptz,timestamptz) from public;
grant execute on function public.create_guest_inspection_request(uuid,uuid,jsonb,timestamptz,timestamptz) to anon,authenticated;

-- Files sent with the request: <request id>/<upload token>/<file id>.<ext> in inspection-attachments.
create or replace function public.can_upload_guest_attachment(object_path text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.inspection_requests r
  where r.id::text=split_part(object_path,'/',1) and r.client_id is null
  and r.upload_token is not null and r.upload_token::text=split_part(object_path,'/',2)
  and r.status='requested' and r.created_at>now()-interval '2 hours'
  and (select count(*) from public.inspection_attachments a where a.request_id=r.id)<20);
$$;
revoke all on function public.can_upload_guest_attachment(text) from public;
grant execute on function public.can_upload_guest_attachment(text) to anon,authenticated;
drop policy if exists guest_attachment_upload on storage.objects;
create policy guest_attachment_upload on storage.objects for insert to anon,authenticated
 with check(bucket_id='inspection-attachments' and public.can_upload_guest_attachment(name));

create or replace function public.add_guest_attachment(request uuid, token uuid, attachment uuid, file_path text,
  file_label text, original_name text, content_type text, byte_size integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.inspection_requests; a public.inspection_attachments;
begin
 select * into r from public.inspection_requests x where x.id=request and x.client_id is null and x.upload_token=token for update;
 if not found then raise exception 'This request no longer accepts files'; end if;
 if r.status<>'requested' or r.created_at<now()-interval '2 hours' then
   raise exception 'Files can be added for 2 hours after sending the request. Email them to your inspector instead';
 end if;
 select * into a from public.inspection_attachments x where x.id=attachment;
 if found then
   if a.request_id=r.id and a.object_path=file_path then return jsonb_build_object('id',a.id,'label',a.label); end if;
   raise exception 'This file was already added with different details';
 end if;
 if (select count(*) from public.inspection_attachments x where x.request_id=r.id)>=20 then raise exception 'A request can hold up to 20 files'; end if;
 if split_part(file_path,'/',1)<>r.id::text or split_part(file_path,'/',2)<>token::text
   or split_part(split_part(file_path,'/',3),'.',1)<>attachment::text
   or not exists(select 1 from storage.objects o where o.bucket_id='inspection-attachments' and o.name=file_path) then
   raise exception 'Upload the file first';
 end if;
 insert into public.inspection_attachments(id,request_id,object_path,label,file_name,mime_type,size_bytes)
 values(attachment,r.id,file_path,trim(file_label),left(coalesce(original_name,'file'),240),content_type,byte_size) returning * into a;
 insert into public.inspection_events(request_id,actor_id,action,note) values(r.id,null,'file_added','Client added: '||a.label);
 return jsonb_build_object('id',a.id,'label',a.label);
end $$;
revoke all on function public.add_guest_attachment(uuid,uuid,uuid,text,text,text,text,integer) from public;
grant execute on function public.add_guest_attachment(uuid,uuid,uuid,text,text,text,text,integer) to anon,authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. The inspector confirms the time and fee (no approval step for clients without an account)
-- ---------------------------------------------------------------------------------------------
create or replace function public.confirm_guest_inspection(request uuid, expected_version integer, beginning timestamptz,
  ending timestamptz, quote numeric, note_text text default '')
returns public.inspection_requests language plpgsql security definer set search_path='' as $$
declare r public.inspection_requests; who uuid:=auth.uid(); was_confirmed boolean;
begin
 if who is null then raise exception 'Sign in to continue'; end if;
 if not exists(select 1 from public.inspection_requests x where x.id=request and x.inspector_id=who) then raise exception 'Request unavailable'; end if;
 perform pg_advisory_xact_lock(hashtextextended(who::text,0));
 select * into r from public.inspection_requests x where x.id=request for update;
 if r.version is distinct from expected_version then raise exception 'This request changed. Refresh before trying again'; end if;
 if r.client_id is not null then raise exception 'This client has an account: send them a proposal instead'; end if;
 if r.status not in('requested','confirmed') then raise exception 'This inspection can''t be confirmed at this stage'; end if;
 if beginning is null or ending is null or quote is null or quote<0 or quote>1000000 or quote='NaN'::numeric then
   raise exception 'Enter the time and the total fee';
 end if;
 if length(coalesce(note_text,''))>2000 then raise exception 'Keep the note within 2000 characters'; end if;
 if coalesce(r.details->>'deadline','')<>'' and (ending at time zone r.timezone)::date>(r.details->>'deadline')::date then
   raise exception 'This time is after the client''s deadline (%)',r.details->>'deadline';
 end if;
 perform public.check_inspection_slot(who,beginning,ending,r.id);
 was_confirmed:=r.status='confirmed';
 update public.inspection_requests x set status='confirmed',starts_at=beginning,ends_at=ending,price=round(quote,2),
   proposal=null,proposed_by=null,prior_status=null,version=x.version+1,updated_at=now()
 where x.id=r.id returning * into r;
 insert into public.inspection_events(request_id,actor_id,action,note)
 values(r.id,who,case when was_confirmed then 'reschedule' else 'confirm' end,
   concat(case when was_confirmed then 'Changed to ' else 'Confirmed for ' end,
     to_char(r.starts_at at time zone r.timezone,'Dy FMDD Mon YYYY, FMHH12:MI AM'),
     '. Total ',r.currency,' ',to_char(r.price,'FM999,999,990.00'),'.',
     case when trim(coalesce(note_text,''))<>'' then ' '||trim(note_text) else '' end));
 return r;
end $$;
revoke all on function public.confirm_guest_inspection(uuid,integer,timestamptz,timestamptz,numeric,text) from public,anon;
grant execute on function public.confirm_guest_inspection(uuid,integer,timestamptz,timestamptz,numeric,text) to authenticated;

-- 4b. Suggest a new time (16 Dec 2026). When the asked time doesn't work, the inspector suggests
-- another time and fee instead of confirming. The client gets an email and answers the inspector by
-- phone or email (they have no account); the inspector then records the answer:
-- accepted -> the new time is booked and the client gets the "confirmed" email;
-- declined -> the request goes back to where it was (new or booked), no email.
-- Nothing is reserved while the client decides; the slot is checked again when it is accepted.
create or replace function public.propose_guest_time(request uuid, expected_version integer, beginning timestamptz,
  ending timestamptz, quote numeric, note_text text default '')
returns public.inspection_requests language plpgsql security definer set search_path='' as $$
declare r public.inspection_requests; who uuid:=auth.uid(); message text:=trim(coalesce(note_text,''));
begin
 if who is null then raise exception 'Sign in to continue'; end if;
 if not exists(select 1 from public.inspection_requests x where x.id=request and x.inspector_id=who) then raise exception 'Request unavailable'; end if;
 perform pg_advisory_xact_lock(hashtextextended(who::text,0));
 select * into r from public.inspection_requests x where x.id=request for update;
 if r.version is distinct from expected_version then raise exception 'This request changed. Refresh before trying again'; end if;
 if r.client_id is not null then raise exception 'This client has an account: send them a proposal instead'; end if;
 if r.status not in('requested','confirmed') then raise exception 'You can suggest a new time only before the inspection starts'; end if;
 if beginning is null or ending is null or ending<=beginning or quote is null or quote<0 or quote>1000000 or quote='NaN'::numeric then
   raise exception 'Enter the time and the total fee';
 end if;
 if beginning<now() then raise exception 'Choose a time in the future'; end if;
 if length(message)>2000 then raise exception 'Keep the note within 2000 characters'; end if;
 if coalesce(r.details->>'deadline','')<>'' and (ending at time zone r.timezone)::date>(r.details->>'deadline')::date then
   raise exception 'This time is after the client''s deadline (%)',r.details->>'deadline';
 end if;
 perform public.check_inspection_slot(who,beginning,ending,r.id);
 update public.inspection_requests x set status='proposed',prior_status=r.status,proposed_by=who,
   proposal=jsonb_build_object('starts_at',beginning,'ends_at',ending,'price',round(quote,2),'message',message,
     'asked_at',r.starts_at,'sent_at',now()),
   version=x.version+1,updated_at=now()
 where x.id=r.id returning * into r;
 insert into public.inspection_events(request_id,actor_id,action,note)
 values(r.id,who,'propose',concat('Suggested ',
   to_char(beginning at time zone r.timezone,'Dy FMDD Mon YYYY, FMHH12:MI AM'),
   '. Total ',r.currency,' ',to_char(round(quote,2),'FM999,999,990.00'),'.',
   case when message<>'' then ' '||message else '' end));
 return r;
end $$;
revoke all on function public.propose_guest_time(uuid,integer,timestamptz,timestamptz,numeric,text) from public,anon;
grant execute on function public.propose_guest_time(uuid,integer,timestamptz,timestamptz,numeric,text) to authenticated;

create or replace function public.answer_guest_proposal(request uuid, expected_version integer, accepted boolean, note_text text default '')
returns public.inspection_requests language plpgsql security definer set search_path='' as $$
declare r public.inspection_requests; who uuid:=auth.uid(); was text; beginning timestamptz; ending timestamptz;
begin
 if who is null then raise exception 'Sign in to continue'; end if;
 if not exists(select 1 from public.inspection_requests x where x.id=request and x.inspector_id=who) then raise exception 'Request unavailable'; end if;
 perform pg_advisory_xact_lock(hashtextextended(who::text,0));
 select * into r from public.inspection_requests x where x.id=request for update;
 if r.version is distinct from expected_version then raise exception 'This request changed. Refresh before trying again'; end if;
 if r.client_id is not null then raise exception 'This client has an account: they answer in NIDEL'; end if;
 if r.status<>'proposed' or r.proposal is null then raise exception 'There is no suggested time waiting for an answer'; end if;
 if accepted is null then raise exception 'Choose whether the client accepted'; end if;
 if length(coalesce(note_text,''))>2000 then raise exception 'Keep the note within 2000 characters'; end if;
 beginning:=(r.proposal->>'starts_at')::timestamptz; ending:=(r.proposal->>'ends_at')::timestamptz;
 was:=concat(to_char(beginning at time zone r.timezone,'Dy FMDD Mon YYYY, FMHH12:MI AM'),
   ', total ',r.currency,' ',to_char((r.proposal->>'price')::numeric,'FM999,999,990.00'));
 if accepted then
   if beginning<now() then raise exception 'The suggested time has passed. Suggest a new time instead'; end if;
   perform public.check_inspection_slot(who,beginning,ending,r.id);
   update public.inspection_requests x set status='confirmed',starts_at=beginning,ends_at=ending,
     price=(r.proposal->>'price')::numeric,proposal=null,proposed_by=null,prior_status=null,version=x.version+1,updated_at=now()
   where x.id=r.id returning * into r;
   insert into public.inspection_events(request_id,actor_id,action,note)
   values(r.id,who,'guest_accepted',concat('Booked for ',was,'.',
     case when trim(coalesce(note_text,''))<>'' then ' '||trim(note_text) else '' end));
 else
   update public.inspection_requests x set status=coalesce(r.prior_status,'requested'),proposal=null,proposed_by=null,prior_status=null,
     version=x.version+1,updated_at=now()
   where x.id=r.id returning * into r;
   insert into public.inspection_events(request_id,actor_id,action,note)
   values(r.id,who,'guest_declined',concat('Not ',was,'.',
     case when trim(coalesce(note_text,''))<>'' then ' '||trim(note_text) else '' end));
 end if;
 return r;
end $$;
revoke all on function public.answer_guest_proposal(uuid,integer,boolean,text) from public,anon;
grant execute on function public.answer_guest_proposal(uuid,integer,boolean,text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 5. The client's private page (/r/<token>): stages, report download and review
-- ---------------------------------------------------------------------------------------------
create or replace function public.guest_request(token uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r public.inspection_requests; v public.inspector_reviews; photo text;
begin
 select * into r from public.inspection_requests x where x.client_access_token=token and x.client_id is null;
 if not found then raise exception 'This link doesn''t work. Open the latest email from your inspector'; end if;
 select * into v from public.inspector_reviews x where x.request_id=r.id;
 select l.photo_path into photo from public.inspector_listings l where l.user_id=r.inspector_id and l.published;
 return jsonb_build_object(
  'status',r.status,'inspectorId',r.inspector_id,'inspectorName',r.inspector_name,'inspectorPhoto',photo,
  'clientName',r.client_name,'address',r.details->>'address','city',r.details->>'city',
  'province',r.details->>'province','postal',r.details->>'postal','country',coalesce(r.details->>'country','CA'),
  'propertyType',r.details->>'propertyType',
  'services',case when jsonb_typeof(r.details->'services')='array' then r.details->'services'
    else jsonb_build_array(r.details->>'service') end,
  'startsAt',r.starts_at,'endsAt',r.ends_at,'timezone',r.timezone,'price',r.price,'currency',r.currency,
  'reportNumber',to_jsonb(r)->>'report_number',
  'requestedAt',r.created_at,
  'confirmedAt',(select min(e.created_at) from public.inspection_events e where e.request_id=r.id and e.action in('confirm','approve','guest_accepted')),
  'proposal',case when r.status='proposed' and r.proposal is not null then jsonb_build_object(
     'startsAt',r.proposal->'starts_at','endsAt',r.proposal->'ends_at','price',r.proposal->'price',
     'message',nullif(r.proposal->>'message',''),'sentAt',r.proposal->'sent_at',
     'inspectorEmail',(select u.email from auth.users u where u.id=r.inspector_id)) end,
  'startedAt',r.started_at,'reportAt',r.report_delivered_at,
  'closedNote',(select e.note from public.inspection_events e where e.request_id=r.id and e.action in('decline','cancel') order by e.id desc limit 1),
  'reports',(select coalesce(jsonb_object_agg(k,jsonb_build_object('url',x->'url','expires',x->'expires')),'{}'::jsonb)
     from jsonb_each(r.client_report_links) e(k,x) where (x->>'expires')::timestamptz>now()),
  'reportsExpired',exists(select 1 from jsonb_each(r.client_report_links) e(k,x) where (x->>'expires')::timestamptz<=now())
     or (r.status='completed' and r.client_report_links='{}'::jsonb and r.report_delivered_at<now()-interval '1 hour'),
  'canReview',r.status='completed' and r.report_delivered_at is not null
     and (v.id is not null and v.created_at>now()-interval '30 days' or v.id is null and r.report_delivered_at>now()-interval '60 days'),
  'review',case when v.id is null then null else jsonb_build_object('rating',v.rating,'body',v.body,'reply',v.reply) end,
  'alertsOff',to_jsonb(r.client_alerts_off));
end $$;
revoke all on function public.guest_request(uuid) from public;
grant execute on function public.guest_request(uuid) to anon,authenticated;

-- After delivering a report, the inspector's browser makes a private download link that works for
-- 7 days and saves it here. resend=true also emails the client again (for an expired link).
create or replace function public.share_guest_report(request uuid, report_kind text, link text, expires timestamptz, resend boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.inspection_requests; who uuid:=auth.uid(); path text;
begin
 select * into r from public.inspection_requests x where x.id=request and x.inspector_id=who for update;
 if not found then raise exception 'Request unavailable'; end if;
 if r.client_id is not null then return r.client_report_links; end if;
 if r.status<>'completed' then raise exception 'Deliver the report first'; end if;
 if report_kind not in('basic','professional') then raise exception 'Choose the basic or professional report'; end if;
 path:=case when report_kind='basic' then r.report_path else r.professional_report_path end;
 if path is null then raise exception 'This report was not delivered'; end if;
 if expires is null or expires<now()+interval '1 day' or expires>now()+interval '8 days' then raise exception 'The link must work for up to 7 days'; end if;
 if link is null or length(link)>4000 or position('/storage/v1/object/sign/inspection-reports/'||path||'?token=' in link)=0 then
   raise exception 'This is not a download link for this report';
 end if;
 update public.inspection_requests x set client_report_links=x.client_report_links||jsonb_build_object(report_kind,
   jsonb_build_object('url',link,'expires',expires)) where x.id=r.id returning * into r;
 if resend then
   insert into public.inspection_events(request_id,actor_id,action,note)
   values(r.id,who,case when report_kind='professional' then 'professional_report_link' else 'report_link' end,
     'Sent the client a new download link for the '||report_kind||' report.');
 end if;
 return (select coalesce(jsonb_object_agg(k,jsonb_build_object('expires',x->'expires')),'{}'::jsonb) from jsonb_each(r.client_report_links) e(k,x));
end $$;
revoke all on function public.share_guest_report(uuid,text,text,timestamptz,boolean) from public,anon;
grant execute on function public.share_guest_report(uuid,text,text,timestamptz,boolean) to authenticated;

-- The client rates the inspector from their private page (1-5 stars, comment up to 1000 characters).
create or replace function public.save_guest_review(token uuid, stars integer, comment text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.inspection_requests; v public.inspector_reviews; words text:=trim(coalesce(comment,'')); label text;
begin
 select * into r from public.inspection_requests x where x.client_access_token=token and x.client_id is null for update;
 if not found then raise exception 'This link doesn''t work. Open the latest email from your inspector'; end if;
 if r.status<>'completed' or r.report_delivered_at is null then raise exception 'You can rate your inspector after you get the report'; end if;
 if stars is null or stars not between 1 and 5 then raise exception 'Choose 1 to 5 stars'; end if;
 if char_length(words)>1000 then raise exception 'Keep your review to 1000 characters'; end if;
 label:=stars||case when stars=1 then ' star' else ' stars' end;
 select * into v from public.inspector_reviews x where x.request_id=r.id for update;
 if v.id is null then
   if r.report_delivered_at<now()-interval '60 days' then raise exception 'Reviews can be written up to 60 days after the report'; end if;
   insert into public.inspector_reviews(request_id,inspector_id,client_id,rating,body,reviewer_name,reviewer_city,service)
   values(r.id,r.inspector_id,null,stars,words,public.review_display_name(r.client_name),
     trim(coalesce(r.details->>'city','')),
     coalesce((select string_agg(s,' + ') from jsonb_array_elements_text(case when jsonb_typeof(r.details->'services')='array'
       then r.details->'services' else '[]'::jsonb end) s),r.details->>'service',''))
   returning * into v;
   insert into public.inspection_events(request_id,actor_id,action,note) values(r.id,null,'review_posted',label);
 else
   if v.created_at<now()-interval '30 days' then raise exception 'Reviews can be changed for 30 days after posting'; end if;
   if v.rating<>stars or v.body<>words then
     update public.inspector_reviews x set rating=stars,body=words,updated_at=now() where x.id=v.id returning * into v;
     insert into public.inspection_events(request_id,actor_id,action,note) values(r.id,null,'review_updated',label);
   end if;
 end if;
 return jsonb_build_object('rating',v.rating,'body',v.body,'reply',v.reply);
end $$;
revoke all on function public.save_guest_review(uuid,integer,text) from public;
grant execute on function public.save_guest_review(uuid,integer,text) to anon,authenticated;

-- ---------------------------------------------------------------------------------------------
-- 6. Emails to clients without an account
-- ---------------------------------------------------------------------------------------------
alter table public.email_alerts drop constraint if exists email_alerts_real_or_test;
alter table public.email_alerts add constraint email_alerts_real_or_test
  check(payload ? 'test' or (request_id is not null and (recipient_id is not null or payload ? 'guest')));
create unique index if not exists email_alerts_guest_event on public.email_alerts(event_id,kind) where recipient_id is null and event_id is not null;
create unique index if not exists email_alerts_guest_once on public.email_alerts(request_id,kind) where recipient_id is null and kind in('reminder','review_request');

-- Saves one alert for one person (or, with no person, for the client of a request without an account).
create or replace function public.queue_email_alert(r public.inspection_requests, from_event bigint, person uuid, alert_kind text, grp text, extra jsonb default '{}')
returns void language plpgsql security definer set search_path='' as $$
declare s public.notification_settings; address text; wanted boolean; to_client boolean:=person=r.client_id; data jsonb:=to_jsonb(r);
begin
 if person is null then
   -- A client without an account: their email is on the request.
   if r.client_id is not null or coalesce(trim(r.client_email),'')='' then return; end if;
   if grp = any(r.client_alerts_off) then return; end if;
   insert into public.email_alerts(request_id,event_id,recipient_id,kind,alert_group,email,payload)
   values(r.id,from_event,null,alert_kind,grp,trim(r.client_email),jsonb_build_object(
     'guest',true,'role','client',
     'name',split_part(trim(r.client_name),' ',1),
     'otherName',r.inspector_name,
     'address',coalesce(r.details->>'address',''),
     'city',concat_ws(', ',nullif(r.details->>'city',''),nullif(r.details->>'province','')),
     'startsAt',r.starts_at,'endsAt',r.ends_at,'timezone',r.timezone,'currency',r.currency,'price',r.price,
     'reportNumber',data->>'report_number',
     'path','/r/'||r.client_access_token,
     'turnOffPath','/alerts?t='||r.client_access_token||'&g='||grp
   )||coalesce(extra,'{}'))
   on conflict do nothing;
   return;
 end if;
 s:=public.alert_settings_for(person);
 wanted:=case grp when 'bookings' then s.bookings when 'reports' then s.reports when 'messages' then s.messages else s.reminders end;
 if not wanted then return; end if;
 select u.email into address from auth.users u where u.id=person;
 if coalesce(trim(address),'')='' then return; end if;
 -- Messages and added details: at most one email per inspection and person every 15 minutes.
 if alert_kind in('message','details_added') and exists(
   select 1 from public.email_alerts a where a.request_id=r.id and a.recipient_id=person and a.kind=alert_kind and a.created_at>now()-interval '15 minutes') then return; end if;
 insert into public.email_alerts(request_id,event_id,recipient_id,kind,alert_group,email,payload)
 values(r.id,from_event,person,alert_kind,grp,trim(address),jsonb_build_object(
   'role',case when to_client then 'client' else 'inspector' end,
   'name',split_part(trim(case when to_client then r.client_name else r.inspector_name end),' ',1),
   'otherName',case when to_client then r.inspector_name else r.client_name end,
   'clientGuest',r.client_id is null,
   'address',coalesce(r.details->>'address',''),
   'city',concat_ws(', ',nullif(r.details->>'city',''),nullif(r.details->>'province','')),
   'startsAt',r.starts_at,'endsAt',r.ends_at,'timezone',r.timezone,'currency',r.currency,
   'reportNumber',data->>'report_number',
   'path',case when to_client then '/client/inspections/' else '/inspector/inspections/' end||r.id,
   'turnOffPath','/alerts?t='||s.unsubscribe_token||'&g='||grp
 )||coalesce(extra,'{}'))
 on conflict do nothing;
end $$;
revoke all on function public.queue_email_alert(public.inspection_requests,bigint,uuid,text,text,jsonb) from public,anon,authenticated;

-- Turns one Messages & activity line into alerts.
create or replace function public.queue_email_alerts() returns trigger
language plpgsql security definer set search_path='' as $$
declare r public.inspection_requests; other uuid;
begin
 select * into r from public.inspection_requests where id=new.request_id;
 if r.id is null then return new; end if;
 -- The other person; null for a client without an account (queue_email_alert then uses their email).
 other:=case when new.actor_id is not distinct from r.client_id then r.inspector_id else r.client_id end;
 case new.action
  when 'requested' then
    perform public.queue_email_alert(r,new.id,r.inspector_id,'request_new','bookings');
    if r.client_id is null then perform public.queue_email_alert(r,new.id,null,'request_sent','bookings'); end if;
  when 'propose' then perform public.queue_email_alert(r,new.id,other,'proposal','bookings',jsonb_build_object(
    'proposedStart',r.proposal->>'starts_at','proposedEnd',r.proposal->>'ends_at','price',r.proposal->'price',
    'message',left(coalesce(r.proposal->>'message',''),600),
    'inspectorEmail',(select u.email from auth.users u where u.id=r.inspector_id)));
  -- The inspector recorded that a client without an account accepted the suggested time.
  when 'guest_accepted' then
    if r.client_id is null then perform public.queue_email_alert(r,new.id,null,'confirmed','bookings',jsonb_build_object('price',r.price)); end if;
  when 'approve' then
    perform public.queue_email_alert(r,new.id,r.client_id,'confirmed','bookings',jsonb_build_object('price',r.price));
    perform public.queue_email_alert(r,new.id,r.inspector_id,'confirmed','bookings',jsonb_build_object('price',r.price));
  when 'confirm' then perform public.queue_email_alert(r,new.id,r.client_id,'confirmed','bookings',jsonb_build_object('price',r.price));
  when 'reschedule' then perform public.queue_email_alert(r,new.id,r.client_id,'rescheduled','bookings',jsonb_build_object('price',r.price));
  when 'reject_proposal' then perform public.queue_email_alert(r,new.id,other,'proposal_declined','bookings');
  when 'withdraw_proposal' then perform public.queue_email_alert(r,new.id,other,'proposal_withdrawn','bookings');
  when 'decline' then perform public.queue_email_alert(r,new.id,r.client_id,'declined','bookings',jsonb_build_object('reason',left(new.note,300)));
  when 'cancel' then perform public.queue_email_alert(r,new.id,other,'cancelled','bookings',jsonb_build_object('reason',left(new.note,300)));
  when 'start' then perform public.queue_email_alert(r,new.id,r.client_id,'started','bookings');
  when 'report_delivered','professional_report_delivered','report_link','professional_report_link' then
    perform public.queue_email_alert(r,new.id,r.client_id,'report_ready','reports',jsonb_build_object(
      'report',case when new.action like 'professional%' then 'professional' else 'basic' end));
  when 'report_replaced','professional_report_replaced','report_removed','professional_report_removed' then
    perform public.queue_email_alert(r,new.id,r.client_id,'report_updated','reports',jsonb_build_object(
      'report',case when new.action like 'professional%' then 'professional' else 'basic' end,
      'removed',new.action like '%removed'));
  when 'message' then
    -- Clients without an account can't read messages in NIDEL yet.
    if other is not null then perform public.queue_email_alert(r,new.id,other,'message','messages'); end if;
  when 'question' then perform public.queue_email_alert(r,new.id,r.inspector_id,'question','messages');
  when 'client_done' then perform public.queue_email_alert(r,new.id,r.inspector_id,'all_done','bookings');
  when 'information_ask' then
    if r.client_id is not null then perform public.queue_email_alert(r,new.id,r.client_id,'details_needed','messages'); end if;
  when 'information_reply' then perform public.queue_email_alert(r,new.id,r.inspector_id,'details_added','messages');
  when 'review_posted' then perform public.queue_email_alert(r,new.id,r.inspector_id,'review_new','bookings');
  when 'file_added' then
    -- Files sent with a new request are part of that request's email.
    if r.status<>'requested' or r.created_at<now()-interval '10 minutes' then
      perform public.queue_email_alert(r,new.id,r.inspector_id,'details_added','messages');
    end if;
  else null;
 end case;
 return new;
exception when others then
 raise warning 'NIDEL email alert skipped for event %: %',new.id,sqlerrm;
 return new;
end $$;
revoke all on function public.queue_email_alerts() from public,anon,authenticated;
drop trigger if exists inspection_events_email_alerts on public.inspection_events;
create trigger inspection_events_email_alerts after insert on public.inspection_events
 for each row execute function public.queue_email_alerts();

-- A fee with its currency, e.g. "$1,250.00 CAD" ('' when there is none).
create or replace function public.email_alert_fee(v text, currency text) returns text
language sql immutable set search_path='' as $$
 select case when public.email_alert_money(v)='' then '' else public.email_alert_money(v)||' '||coalesce(nullif(currency,''),'CAD') end;
$$;
revoke all on function public.email_alert_fee(text,text) from public,anon,authenticated;

-- Builds the email for one alert, in the NIDEL Inspect look (white card, charcoal text, emerald button).
create or replace function public.email_alert_message(a public.email_alerts, cfg public.email_alert_config) returns jsonb
language plpgsql stable set search_path='' as $$
declare
 d jsonb:=coalesce(a.payload,'{}');
 to_client boolean:=d->>'role'='client';
 guest boolean:=coalesce((d->>'guest')::boolean,false);
 other text; first_other text; place text; at_time text; report text; fee text; reason text;
 subject text; heading text; button_text text; lines text[]; note text;
 group_name text; site text; button_link text; turn_off text; brand text; footer text;
 show_button boolean; button_html text:=''; button_line text:='';
 details text[]:='{}'; detail_html text:=''; detail_text text:=''; line_html text:=''; html text; body text; i integer;
begin
 other:=coalesce(nullif(d->>'otherName',''),case when to_client then 'Your inspector' else 'Your client' end);
 first_other:=split_part(other,' ',1);
 place:=coalesce(nullif(d->>'address',''),'the property');
 at_time:=public.email_alert_when(d->>'startsAt',d->>'timezone');
 report:=case when d->>'report'='professional' then 'professional' else 'basic' end;
 fee:=public.email_alert_fee(d->>'price',d->>'currency');
 reason:=case when coalesce(d->>'reason','')<>'' then 'Reason: '||(d->>'reason') else '' end;

 case a.kind
  when 'request_new' then
   subject:='New inspection request: '||place; heading:='You have a new inspection request';
   lines:=array[other||' asked for an inspection at '||place||case when at_time<>'' then ' on '||at_time else '' end||'.',
     case when coalesce((d->>'clientGuest')::boolean,false) then 'Review it, then confirm a time and fee. '||split_part(other,' ',1)||' gets an email.'
       else 'Review the request, then propose a time and fee.' end];
   button_text:='Review the request';
  when 'request_sent' then
   subject:='Request sent to '||other; heading:='Your request is with '||first_other;
   lines:=array['We sent your inspection request for '||place||' to '||other||'.',
     'You asked for '||at_time||'. '||first_other||' will confirm the time and the fee, and we''ll email you as soon as they do.'];
   button_text:='View your request';
  when 'proposal' then
   if guest then
     -- A client without an account answers the inspector directly; the inspector records the answer.
     subject:=first_other||' suggested a new time for your inspection';
     heading:=first_other||' suggested a new time';
     lines:=array[
       first_other||' can''t make '||coalesce(nullif(at_time,''),'the time you asked for')||'. Instead, they suggest '
         ||coalesce(nullif(public.email_alert_when(d->>'proposedStart',d->>'timezone'),''),'a new time')
         ||' for the inspection at '||place||case when fee<>'' then ', total fee '||fee else '' end||'.',
       case when coalesce(d->>'message','')<>'' then first_other||' says: "'||(d->>'message')||'"' else '' end,
       'Does this work for you? Call or email '||first_other
         ||case when coalesce(d->>'inspectorEmail','')<>'' then ' at '||(d->>'inspectorEmail') else '' end
         ||' to say yes or to ask for another time. Nothing is booked until '||first_other||' confirms.'];
     at_time:=public.email_alert_when(d->>'proposedStart',d->>'timezone');
     button_text:='View your request';
   else
   subject:=other||' proposed a time and fee'; heading:='A new proposal is waiting for you';
   lines:=array[other||' proposed '||coalesce(nullif(public.email_alert_when(d->>'proposedStart',d->>'timezone'),''),'a new time')
       ||' for the inspection at '||place||case when fee<>'' then ', total '||fee else '' end||'.',
     'Accept or decline it in NIDEL. The appointment is reserved only after it is accepted.'];
   button_text:='Review the proposal';
   end if;
  when 'confirmed' then
   subject:='Inspection confirmed: '||coalesce(nullif(at_time,''),place); heading:='Your inspection is confirmed';
   lines:=array[case when to_client then 'Your inspection at '||place||' with '||other||' is confirmed for '||at_time||'.'
       else other||' accepted. The inspection at '||place||' is confirmed for '||at_time||'.' end,
     case when fee<>'' then 'Total fee: '||fee||'. Payment is arranged directly with '||case when to_client then first_other else 'the client' end||'.' else '' end];
   button_text:=case when guest then 'View your inspection' else 'Open the inspection' end;
  when 'rescheduled' then
   subject:='Inspection updated: '||coalesce(nullif(at_time,''),place); heading:='Your inspection was updated';
   lines:=array[other||' changed your inspection at '||place||'. It is now on '||at_time||'.',
     case when fee<>'' then 'Total fee: '||fee||'.' else '' end];
   button_text:='View your inspection';
  when 'proposal_declined' then
   subject:=other||' declined the proposal'; heading:='Your proposal was declined';
   lines:=array[other||' declined the proposed time and fee for '||place||'.','You can send a new proposal in NIDEL.'];
   button_text:='Open the inspection';
  when 'proposal_withdrawn' then
   subject:=other||' withdrew their proposal'; heading:='A proposal was withdrawn';
   lines:=array[other||' withdrew the proposal for '||place||'. Nothing else has changed.'];
   button_text:='Open the inspection';
  when 'declined' then
   subject:='Your inspection request was declined'; heading:='Your request was declined';
   lines:=array[other||' can''t take the inspection at '||place||'.',reason,
     case when guest then 'You can ask another inspector.' else 'You can book another inspector in NIDEL.' end];
   button_text:=case when guest then 'View your request' else 'Open NIDEL' end;
  when 'cancelled' then
   subject:='Inspection cancelled: '||place; heading:='An inspection was cancelled';
   lines:=array[other||' cancelled the inspection at '||place||case when at_time<>'' then ' on '||at_time else '' end||'.',reason];
   button_text:=case when guest then 'View your inspection' else 'Open the inspection' end;
  when 'started' then
   subject:='Your inspection has started'; heading:='Your inspection has started';
   lines:=array[other||' has started the inspection at '||place||'.','We''ll email you when the report is ready.'];
   button_text:=case when guest then 'View your inspection' else 'Open the inspection' end;
  when 'report_ready' then
   subject:='Your '||report||' inspection report is ready'; heading:='Your report is ready';
   lines:=case when guest then array[other||' sent the '||report||' report for '||place||'.',
       'Use the button below to download it. The link works for 7 days, so save a copy.']
     else array[other||' delivered the '||report||' report for '||place||'.',
       'Open it in NIDEL. Reports are never sent by email, to keep them private.'] end;
   button_text:=case when guest then 'Download your report' else 'Open your report' end;
  when 'report_updated' then
   subject:='Your inspection report was updated'; heading:='Your report was updated';
   lines:=array[case when d->>'removed'='true' then other||' removed the '||report||' report for '||place||'. A new version will follow.'
     else other||' replaced the '||report||' report for '||place||'.'||case when guest then ' Download the new version from your inspection page.' else ' The new version is in NIDEL.' end end];
   button_text:=case when guest then 'View your inspection' else 'Open the inspection' end;
  when 'review_request' then
   subject:='How did '||first_other||' do?'; heading:='Rate your inspection';
   lines:=array['Your report for '||place||' arrived a couple of days ago.',
     'A quick rating helps '||first_other||' and the next home buyer. It takes less than a minute.'];
   button_text:='Rate '||first_other;
  when 'review_new' then
   subject:='New review from '||other; heading:='You have a new review';
   lines:=array[other||' rated the inspection at '||place||'.','It shows on your public profile. You can reply in public.'];
   button_text:='See the review';
  when 'message' then
   subject:='New message from '||other; heading:='You have a new message';
   lines:=array[other||' sent you a message about the inspection at '||place||'.','Read and reply in NIDEL.'];
   button_text:='Read the message';
  when 'question' then
   subject:=other||' has a question about the report'; heading:='Your client has a question';
   lines:=array[other||' asked a question about the report for '||place||'.','Reply in NIDEL.'];
   button_text:='Reply to the client';
  when 'all_done' then
   subject:=other||' confirmed: all done'; heading:='The inspection is all done';
   lines:=array[other||' confirmed that everything is OK with the inspection at '||place||'.'];
   button_text:='Open the inspection';
  when 'details_needed' then
   subject:='Your inspector needs more details'; heading:='Your inspector needs more details';
   lines:=array[other||' asked for more details about '||place||'.','Reply or add files in NIDEL.'];
   button_text:='Add the details';
  when 'details_added' then
   subject:=other||' added details'; heading:='New details from your client';
   lines:=array[other||' added files for the inspection at '||place||'.'];
   button_text:='See the details';
  when 'reminder' then
   subject:='Reminder: inspection tomorrow at '||public.email_alert_when(d->>'startsAt',d->>'timezone',false);
   heading:='Your inspection is tomorrow';
   lines:=array[case when to_client then 'Your inspection at '||place||' with '||other||' is tomorrow, '||at_time||'.'
     else 'Your inspection at '||place||' for '||other||' is tomorrow, '||at_time||'.' end];
   button_text:=case when guest then 'View your inspection' else 'Open the inspection' end;
  else return null;
 end case;
 if d ? 'test' then subject:='Test: '||subject; end if;
 -- Only the report emails (and the rating email, which needs a link to rate) carry a button.
 show_button:=a.kind in ('report_ready','review_request') or (a.kind='report_updated' and coalesce(d->>'removed','')<>'true');

 select coalesce(array_agg(regexp_replace(l,'([ap]\.m\.)\.','\1','g') order by n),'{}') into lines
 from unnest(lines) with ordinality u(l,n) where coalesce(l,'')<>'';

 group_name:=case a.alert_group when 'bookings' then 'booking updates' when 'reports' then 'report updates'
   when 'messages' then 'message alerts' when 'reminders' then 'reminders' else 'these emails' end;
 site:=rtrim(cfg.site_url,'/');
 button_link:=site||case when left(coalesce(nullif(d->>'path',''),'/'),1)='/' then coalesce(nullif(d->>'path',''),'/') else '/'||(d->>'path') end
   ||case when a.kind='review_request' then '#review' else '' end;
 turn_off:=site||case when coalesce(d->>'turnOffPath','')='' then '/'
   when left(d->>'turnOffPath',1)='/' then d->>'turnOffPath' else '/'||(d->>'turnOffPath') end;
 brand:=coalesce(nullif(cfg.business_name,''),'NIDEL Inspect');
 footer:=brand||' · '||coalesce(cfg.mailing_address,'')||' · '||coalesce(cfg.contact_email,'');
 note:=case when guest then 'Please don''t reply to this email. To change anything, contact '||other||' directly.'
   else 'Please don''t reply to this email. Reply inside NIDEL instead.' end;

 details:=array[
   'Property',concat_ws(', ',nullif(d->>'address',''),nullif(d->>'city','')),
   case when a.kind='proposal' and guest then 'Suggested time' else 'Appointment' end,at_time,
   case when to_client then 'Inspector' else 'Client' end,coalesce(d->>'otherName',''),
   'Report no.',coalesce(d->>'reportNumber','')];
 for i in 1..4 loop
   if details[i*2]<>'' then
     detail_html:=detail_html||'<tr><td style="padding:10px 14px;border-top:1px solid #e7e5e4;font-size:13px;color:#6b6560;width:120px;vertical-align:top;">'
       ||public.email_alert_escape(details[i*2-1])||'</td><td style="padding:10px 14px;border-top:1px solid #e7e5e4;font-size:15px;color:#1c1917;">'
       ||public.email_alert_escape(details[i*2])||'</td></tr>';
     detail_text:=detail_text||details[i*2-1]||': '||details[i*2]||chr(10);
   end if;
 end loop;
 if show_button then
   button_html:='<a href="'||public.email_alert_escape(button_link)||'" style="display:inline-block;background:#047857;color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold;padding:13px 22px;border-radius:10px;">'||public.email_alert_escape(button_text)||'</a>';
   button_line:=button_text||': '||button_link||chr(10)||chr(10);
 end if;
 for i in 1..coalesce(array_length(lines,1),0) loop
   line_html:=line_html||'<p style="margin:0 0 12px;font-size:16px;line-height:1.55;color:#44403c;">'||public.email_alert_escape(lines[i])||'</p>';
 end loop;

 html:='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>'||public.email_alert_escape(subject)||'</title></head>'||chr(10)
  ||'<body style="margin:0;padding:0;background:#f5f5f0;font-family:Inter,Arial,Helvetica,sans-serif;color:#1c1917;">'||chr(10)
  ||'<div style="display:none;max-height:0;overflow:hidden;">'||public.email_alert_escape(lines[1])||'</div>'||chr(10)
  ||'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f0;padding:24px 12px;"><tr><td align="center">'||chr(10)
  ||'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e7e5e4;border-radius:14px;overflow:hidden;">'||chr(10)
  ||'<tr><td style="border-bottom:1px solid #e7e5e4;padding:18px 24px;font-size:17px;font-weight:bold;color:#1c1917;"><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:#047857;margin-right:8px;"></span>NIDEL <span style="font-weight:normal;color:#6b6560;">Inspect</span></td></tr>'||chr(10)
  ||'<tr><td style="padding:26px 24px 6px;">'||chr(10)
  ||'<p style="margin:0 0 6px;font-size:15px;color:#6b6560;">Hi '||public.email_alert_escape(coalesce(nullif(d->>'name',''),'there'))||',</p>'||chr(10)
  ||'<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#1c1917;font-weight:bold;">'||public.email_alert_escape(heading)||'</h1>'||chr(10)
  ||line_html||chr(10)
  ||'</td></tr>'||chr(10)
  ||case when detail_html<>'' then '<tr><td style="padding:4px 24px 8px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e7e5e4;border-top:0;border-collapse:collapse;">'||detail_html||'</table></td></tr>' else '' end||chr(10)
  ||'<tr><td style="padding:'||case when show_button then '18px' else '6px' end||' 24px 26px;">'||button_html||chr(10)
  ||'<p style="margin:'||case when show_button then '16px' else '0' end||' 0 0;font-size:13px;line-height:1.6;color:#6b6560;">'||public.email_alert_escape(note)||'</p></td></tr>'||chr(10)
  ||'</table>'||chr(10)
  ||'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;"><tr><td style="padding:16px 24px;font-size:12px;line-height:1.7;color:#6b6560;text-align:center;">'||chr(10)
  ||'You get this email because of an inspection booked with '||public.email_alert_escape(brand)||'. <a href="'||public.email_alert_escape(turn_off)||'" style="color:#047857;">Turn off '||public.email_alert_escape(group_name)||'</a>.<br>'||chr(10)
  ||public.email_alert_escape(footer)||chr(10)
  ||'</td></tr></table>'||chr(10)
  ||'</td></tr></table></body></html>';

 body:='Hi '||coalesce(nullif(d->>'name',''),'there')||','||chr(10)||chr(10)||heading||chr(10)||chr(10)
  ||coalesce(array_to_string(lines,chr(10))||chr(10),'')||chr(10)
  ||detail_text||chr(10)
  ||button_line
  ||note||chr(10)||chr(10)
  ||'Turn off '||group_name||': '||turn_off||chr(10)
  ||footer;

 return jsonb_build_object('from',cfg.from_address,'to',jsonb_build_array(a.email),'subject',subject,'html',html,'text',body,
   'headers',jsonb_build_object('List-Unsubscribe','<'||turn_off||'>'),
   'tags',jsonb_build_array(jsonb_build_object('name','kind','value',a.kind)));
end $$;
revoke all on function public.email_alert_message(public.email_alerts,public.email_alert_config) from public,anon,authenticated;

-- Every hour (pg_cron, set up by 06): reminders at 10 a.m. the day before, and one rating email
-- two days after a report reaches a client without an account.
create or replace function public.queue_email_reminders(moment timestamptz default now()) returns integer
language plpgsql security definer set search_path='' as $$
declare r public.inspection_requests; queued integer:=0;
begin
 for r in select * from public.inspection_requests where status='confirmed' and starts_at>moment and starts_at<moment+interval '2 days' loop
   begin
     if extract(hour from moment at time zone r.timezone)=10 and (r.starts_at at time zone r.timezone)::date=(moment at time zone r.timezone)::date+1 then
       perform public.queue_email_alert(r,null,r.client_id,'reminder','reminders');
       perform public.queue_email_alert(r,null,r.inspector_id,'reminder','reminders');
       queued:=queued+1;
     end if;
   exception when others then raise warning 'NIDEL reminder skipped for %: %',r.id,sqlerrm;
   end;
 end loop;
 for r in select * from public.inspection_requests x where x.client_id is null and x.status='completed'
   and x.report_delivered_at<=moment-interval '2 days' and x.report_delivered_at>moment-interval '5 days'
   and not exists(select 1 from public.inspector_reviews v where v.request_id=x.id) loop
   begin
     perform public.queue_email_alert(r,null,null,'review_request','bookings');
     queued:=queued+1;
   exception when others then raise warning 'NIDEL review request skipped for %: %',r.id,sqlerrm;
   end;
 end loop;
 return queued;
end $$;
revoke all on function public.queue_email_reminders(timestamptz) from public,anon,authenticated;

-- The "turn off" link also works for clients without an account (their private page token).
create or replace function public.email_alerts_by_link(token uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.notification_settings; r public.inspection_requests;
begin
 select * into s from public.notification_settings where unsubscribe_token=token;
 if s.user_id is not null then
   return jsonb_build_object('bookings',s.bookings,'reports',s.reports,'messages',s.messages,'reminders',s.reminders);
 end if;
 select * into r from public.inspection_requests x where x.client_access_token=token and x.client_id is null;
 if r.id is null then raise exception 'This link doesn''t work. Open the latest email instead'; end if;
 return jsonb_build_object('bookings',not 'bookings'=any(r.client_alerts_off),'reports',not 'reports'=any(r.client_alerts_off),
   'messages',not 'messages'=any(r.client_alerts_off),'reminders',not 'reminders'=any(r.client_alerts_off),'guest',true);
end $$;
revoke all on function public.email_alerts_by_link(uuid) from public;
grant execute on function public.email_alerts_by_link(uuid) to anon,authenticated;

create or replace function public.turn_off_email_alerts(token uuid, alert_group text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare found_user uuid; found_request uuid;
begin
 if alert_group not in('bookings','reports','messages','reminders') then raise exception 'Choose which emails to turn off'; end if;
 update public.notification_settings s set
   bookings=case when alert_group='bookings' then false else s.bookings end,
   reports=case when alert_group='reports' then false else s.reports end,
   messages=case when alert_group='messages' then false else s.messages end,
   reminders=case when alert_group='reminders' then false else s.reminders end,
   updated_at=now()
 where s.unsubscribe_token=token returning s.user_id into found_user;
 if found_user is null then
   update public.inspection_requests x set client_alerts_off=array(select distinct g from unnest(x.client_alerts_off||alert_group) g order by g)
   where x.client_access_token=token and x.client_id is null returning x.id into found_request;
   if found_request is null then raise exception 'This link doesn''t work. Open the latest email instead'; end if;
 end if;
 return public.email_alerts_by_link(token);
end $$;
revoke all on function public.turn_off_email_alerts(uuid,text) from public;
grant execute on function public.turn_off_email_alerts(uuid,text) to anon,authenticated;

-- ---------------------------------------------------------------------------------------------
-- 7. Check
-- ---------------------------------------------------------------------------------------------
create or replace function public.inspector_only_ready() returns text
language plpgsql stable security definer set search_path='' as $$
begin
 if exists(select 1 from information_schema.columns where table_schema='public' and table_name='inspection_requests'
   and column_name='client_id' and is_nullable='NO') then return 'client_id still required: run this file again'; end if;
 if not exists(select 1 from pg_policies where policyname='guest_attachment_upload') then return 'guest file upload rule missing: run this file again'; end if;
 if to_regprocedure('public.answer_guest_proposal(uuid,integer,boolean,text)') is null then return 'suggest-a-new-time step missing: run this file again'; end if;
 return 'ready';
end $$;
revoke all on function public.inspector_only_ready() from public,anon,authenticated;

commit;
