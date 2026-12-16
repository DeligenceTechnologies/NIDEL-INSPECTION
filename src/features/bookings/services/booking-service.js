import { validateReportFile } from "../model/report-file.js";
import { validateSupportingFile } from "../model/supporting-files.js";
import { uuid } from "../../../lib/uuid.js";
import { quietly } from "../../../lib/logger.js";
import { createReviewService } from "../../reviews/review-service.js";
// Private documents and reports open through links that expire after 60 seconds.
const FILE_LINK_SECONDS = 60;
// Clients without an account download their report with a link that works for
// 7 days (supabase/08-inspector-only.sql, share_guest_report).
const GUEST_REPORT_SECONDS = 7 * 86400;
// All writes go through permission-checked database functions. No local storage fallback.
export function bookingError(e) {
  const message = e?.message || "";
  // Setup problems: a plain message for people, the details for the console.
  if (
    /schema cache|does not exist|Could not find|Bucket not found|Unsupported action/i.test(
      message,
    )
  ) {
    console.warn(
      "NIDEL setup: run the supabase/*.sql files in order (01 to 08).",
      message,
    );
    return "This part of NIDEL isn't set up yet. No changes were saved. Please contact support.";
  }
  if (/Failed to fetch|NetworkError|Load failed/i.test(message))
    return "No connection. Check your internet and try again.";
  return message || "Could not reach the server. Please try again.";
}
export function createBookingService(client) {
  if (!client)
    return new Proxy(
      {},
      {
        get: () => async () => {
          throw Error("Supabase is not connected.");
        },
      },
    );
  const result = async (promise) => {
    if (!client) throw Error("Supabase is not connected.");
    const { data, error } = await promise;
    if (error) throw error;
    return data;
  };
  // A 7-day download link for a client without an account, saved on the
  // request so their private page and emails can offer it.
  async function shareGuestReport(r, kind = "basic", resend = false) {
    const path =
      kind === "professional" ? r.professional_report_path : r.report_path;
    if (!path) throw Error("This report was not delivered.");
    const { signedUrl } = await result(
      client.storage
        .from("inspection-reports")
        .createSignedUrl(path, GUEST_REPORT_SECONDS),
    );
    return result(
      client.rpc("share_guest_report", {
        request: r.id,
        report_kind: kind,
        link: signedUrl,
        // A minute early, so the page never offers a link that just expired.
        expires: new Date(
          Date.now() + GUEST_REPORT_SECONDS * 1000 - 60000,
        ).toISOString(),
        resend,
      }),
    );
  }
  return {
    shareGuestReport,
    // BOOKING PAGE (no login): send a request, then its files (for 2 hours).
    guestCreate: (id, inspector, details, starts, ends) =>
      result(
        client.rpc("create_guest_inspection_request", {
          request: id,
          inspector,
          payload: details,
          beginning: starts,
          ending: ends,
        }),
      ),
    async guestUpload(id, uploadToken, entry) {
      const ext = await validateSupportingFile(entry.file);
      if (!entry.label.trim() || entry.label.trim().length > 120)
        throw Error("Give each file a name of up to 120 characters.");
      const path = `${id}/${uploadToken}/${entry.id}.${ext}`;
      const uploaded = await client.storage
        .from("inspection-attachments")
        .upload(path, entry.file, {
          contentType: entry.file.type,
          upsert: false,
        });
      if (
        uploaded.error &&
        !/already exists|duplicate/i.test(uploaded.error.message)
      )
        throw uploaded.error;
      return result(
        client.rpc("add_guest_attachment", {
          request: id,
          token: uploadToken,
          attachment: entry.id,
          file_path: path,
          file_label: entry.label.trim(),
          original_name: entry.file.name.slice(0, 240),
          content_type: entry.file.type,
          byte_size: entry.file.size,
        }),
      );
    },
    // The client's private page (/r/<token>) and their star rating.
    guestRequest: (token) => result(client.rpc("guest_request", { token })),
    guestReview: (token, stars, comment = "") =>
      result(client.rpc("save_guest_review", { token, stars, comment })),
    // Which days an inspector has openings (shown on the booking page).
    calendar: (inspector, firstDay) =>
      result(
        client.rpc("public_inspector_calendar", {
          inspector,
          first_day: firstDay,
        }),
      ),
    // The inspector confirms (or changes) the time and fee of a request from
    // someone without an account. The client gets an email.
    confirmGuest: (r, proposal, note = "") =>
      result(
        client.rpc("confirm_guest_inspection", {
          request: r.id,
          expected_version: r.version,
          beginning: proposal.starts,
          ending: proposal.ends,
          quote: proposal.price,
          note_text: note,
        }),
      ),
    // The inspector suggests a new time and fee to a client without an
    // account. The client gets an email and answers the inspector directly.
    proposeGuest: (r, proposal, note = "") =>
      result(
        client.rpc("propose_guest_time", {
          request: r.id,
          expected_version: r.version,
          beginning: proposal.starts,
          ending: proposal.ends,
          quote: proposal.price,
          note_text: note,
        }),
      ),
    // The inspector records the client's answer to the suggested time:
    // accepted books it (the client gets the confirmation email).
    answerGuest: (r, accepted, note = "") =>
      result(
        client.rpc("answer_guest_proposal", {
          request: r.id,
          expected_version: r.version,
          accepted,
          note_text: note,
        }),
      ),
    // Star ratings and comments (supabase/07-inspector-reviews.sql).
    ...createReviewService(client),
    directory: (id = null, province = null) =>
      result(
        client.rpc("inspector_directory", {
          profile_id: id,
          province_filter: province,
        }),
      ),
    listing: (id) =>
      result(
        client
          .from("inspector_listings")
          .select("published")
          .eq("user_id", id)
          .maybeSingle(),
      ),
    publish: (visible) =>
      result(client.rpc("set_inspector_listing", { visible })),
    getRequest: (id) =>
      result(
        client
          .from("inspection_requests")
          .select("*")
          .eq("id", id)
          .maybeSingle(),
      ),
    list: () =>
      result(
        client
          .from("inspection_requests")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),
      ),
    events: (id) =>
      result(
        client
          .from("inspection_events")
          .select("*")
          .eq("request_id", id)
          .order("id", { ascending: true }),
      ),
    // Notification bell: the latest activity on this person's inspections done
    // by the other person (database rules only return their own inspections).
    recentActivity: (userId, limit = 20) =>
      result(
        client
          .from("inspection_events")
          .select(
            "id,request_id,actor_id,action,note,created_at,request:inspection_requests(client_id,inspector_id,client_name,inspector_name,address:details->>address)",
          )
          // Steps by a client without an account have no person (null).
          .or(`actor_id.is.null,actor_id.neq.${userId}`)
          .order("created_at", { ascending: false })
          .limit(limit),
      ),
    create: (id, inspector, details, starts, ends) =>
      result(
        client.rpc("create_inspection_request", {
          request_id: id,
          inspector,
          payload: details,
          beginning: starts,
          ending: ends,
          zone: details.timezone,
        }),
      ),
    startInspection: (r, checklist) =>
      result(
        client.rpc("start_inspection", {
          request_id: r.id,
          expected_version: r.version,
          checklist,
        }),
      ),
    act: (r, action, note = "", proposal = {}) =>
      result(
        client.rpc("act_on_inspection", {
          request_id: r.id,
          expected_version: r.version,
          action_name: action,
          note_text: note,
          beginning: proposal.starts || null,
          ending: proposal.ends || null,
          quote: proposal.price ?? null,
        }),
      ),
    attachments: (id) =>
      result(
        client
          .from("inspection_attachments")
          .select("*")
          .eq("request_id", id)
          .order("created_at"),
      ),
    questions: (id) =>
      result(
        client
          .from("inspection_questions")
          .select("*")
          .eq("request_id", id)
          .order("created_at"),
      ),
    information: (id, qid, operation, body) =>
      result(
        client.rpc("inspection_information", {
          request_id: id,
          question_id: qid,
          operation,
          body,
        }),
      ),
    async uploadAttachment(id, entry) {
      const ext = await validateSupportingFile(entry.file);
      if (!entry.label.trim() || entry.label.trim().length > 120)
        throw Error("Enter a file name/type of up to 120 characters.");
      const path = id + "/" + entry.id + "." + ext;
      const uploaded = await client.storage
        .from("inspection-attachments")
        .upload(path, entry.file, {
          contentType: entry.file.type,
          upsert: false,
        });
      if (
        uploaded.error &&
        !/already exists|duplicate/i.test(uploaded.error.message)
      )
        throw uploaded.error;
      return result(
        client.rpc("add_inspection_attachment", {
          request_id: id,
          attachment_id: entry.id,
          object_path: path,
          file_label: entry.label.trim(),
          original_name: entry.file.name.slice(0, 240),
          content_type: entry.file.type,
          byte_size: entry.file.size,
        }),
      );
    },
    async attachmentLink(path) {
      return (
        await result(
          client.storage
            .from("inspection-attachments")
            .createSignedUrl(path, FILE_LINK_SECONDS),
        )
      ).signedUrl;
    },
    async uploadReport(r, file, onPhase = () => {}) {
      await validateReportFile(file);
      onPhase("Uploading report…");
      const path = `${r.id}/${uuid()}.pdf`;
      await result(
        client.storage.from("inspection-reports").upload(path, file, {
          contentType: "application/pdf",
          upsert: false,
        }),
      );
      onPhase("Submitting report…");
      const next = await result(
        client.rpc("deliver_inspection_report", {
          request_id: r.id,
          expected_version: r.version,
          object_path: path,
        }),
      );
      // A client without an account gets a 7-day download link by email.
      // Best effort: the inspector can send it again from the request page.
      if (!next.client_id)
        await shareGuestReport(next, "basic").catch(
          quietly("sharing the report link with the client"),
        );
      // A replaced report is no longer visible to the client; delete its file.
      // Best effort: if this fails the old file stays private to the inspector.
      if (r.report_path && r.report_path !== path)
        await client.storage
          .from("inspection-reports")
          .remove([r.report_path])
          .catch(quietly("removing the replaced report file"));
      return next;
    },
    async removeReport(r, reason = "") {
      // Withdraw first, so the client loses access before the file is deleted.
      const next = await result(
        client.rpc("remove_inspection_report", {
          request_id: r.id,
          expected_version: r.version,
          note_text: reason.trim(),
        }),
      );
      if (r.report_path)
        await client.storage
          .from("inspection-reports")
          .remove([r.report_path])
          .catch(quietly("removing the deleted report file"));
      return next;
    },
    // Professional report: same private storage, delivered next to the basic report.
    async uploadProfessionalReport(r, file, onPhase = () => {}) {
      await validateReportFile(file);
      onPhase("Uploading report…");
      const path = `${r.id}/${uuid()}.pdf`;
      await result(
        client.storage.from("inspection-reports").upload(path, file, {
          contentType: "application/pdf",
          upsert: false,
        }),
      );
      onPhase("Submitting report…");
      const next = await result(
        client.rpc("deliver_professional_report", {
          request_id: r.id,
          expected_version: r.version,
          object_path: path,
        }),
      );
      if (!next.client_id)
        await shareGuestReport(next, "professional").catch(
          quietly("sharing the professional report link with the client"),
        );
      if (r.professional_report_path && r.professional_report_path !== path)
        await client.storage
          .from("inspection-reports")
          .remove([r.professional_report_path])
          .catch(quietly("removing the replaced professional report file"));
      return next;
    },
    async removeProfessionalReport(r, reason = "") {
      const next = await result(
        client.rpc("remove_professional_report", {
          request_id: r.id,
          expected_version: r.version,
          note_text: reason.trim(),
        }),
      );
      if (r.professional_report_path)
        await client.storage
          .from("inspection-reports")
          .remove([r.professional_report_path])
          .catch(quietly("removing the deleted professional report file"));
      return next;
    },
    async reportLink(path) {
      const data = await result(
        client.storage
          .from("inspection-reports")
          .createSignedUrl(path, FILE_LINK_SECONDS),
      );
      return data.signedUrl;
    },
  };
}
