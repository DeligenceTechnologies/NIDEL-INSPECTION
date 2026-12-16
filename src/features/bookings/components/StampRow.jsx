/*
THE STAMP ROW: an inspection's four sign-offs (Requested, Confirmed,
Inspected, Report sent) drawn like the boxes of a permit card. A finished
stage carries a violet rubber stamp with its date; a declined or cancelled
request is marked across the row.
request: a request row (or the client page data). events: optional, for dates.
compact: the small version used in lists. landing: animate the newest stamp.
*/
import React from "react";
import { Check } from "lucide-react";
import { stampsFor } from "../model/booking-model.js";
import { stampDate } from "../../inspector-workspace/workspace-model.js";

const STAMP_WORD = {
  requested: "Received",
  confirmed: "Confirmed",
  inspected: "Inspected",
  report: "Sent",
};

export default function StampRow({
  request,
  events = [],
  compact = false,
  landing = "",
  label = "Inspection progress",
}) {
  const { stamps, closed } = stampsFor(request, events);
  const zone = request.timezone || "America/Toronto";
  const done = stamps.filter((s) => s.done).length;
  if (compact) {
    // Four small boxes and the latest sign-off in words.
    const latest = [...stamps].reverse().find((s) => s.done);
    return (
      <span className="n-stamps-mini">
        <span
          className="n-stamps-boxes"
          role="img"
          aria-label={`${label}: ${stamps
            .map((s) => s.label + (s.done ? " done" : " not yet"))
            .join(", ")}`}
        >
          {stamps.map((s) => (
            <i key={s.key} className={s.done ? "is-done" : ""}>
              {s.done && <Check size={13} strokeWidth={3} aria-hidden="true" />}
            </i>
          ))}
        </span>
        <span className={"n-stamps-text" + (closed ? " is-closed" : "")}>
          {closed
            ? closed === "declined"
              ? "Declined"
              : "Cancelled"
            : latest.label +
              (latest.at ? " " + stampDate(latest.at, zone) : "")}
        </span>
      </span>
    );
  }
  return (
    <ol
      className="n-stamps"
      aria-label={`${label}: ${done} of 4 done${closed ? ", " + closed : ""}`}
    >
      {stamps.map((s) => (
        <li key={s.key}>
          <span className="n-stamp-label">{s.label}</span>
          {s.done ? (
            <span
              className={"n-stamp" + (landing === s.key ? " is-landing" : "")}
            >
              {STAMP_WORD[s.key]}
              {s.at && <small>{stampDate(s.at, zone)}</small>}
            </span>
          ) : (
            <span className="n-stamp-empty" aria-hidden="true" />
          )}
        </li>
      ))}
      {closed && (
        <li className="n-void" aria-hidden="true">
          <span>{closed}</span>
        </li>
      )}
    </ol>
  );
}
