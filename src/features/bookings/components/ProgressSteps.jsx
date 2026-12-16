/*
PROGRESS STEPS: where an inspection stands, in four steps
(Requested → Confirmed → Inspected → Report sent), each with its date once done.
A declined or cancelled request shows that instead of the next step.

Props
  request  a request row, or the client page data
  events   optional history rows, used to find each step's date
  compact  the one-line version used in lists
  landing  the key of a step that just finished (it animates in)
  waitingText  shown under the next step while a suggested new time waits for
           the client's answer
*/
import React from "react";
import { Check, X } from "lucide-react";
import { progressFor } from "../model/booking-model.js";
import { shortDate } from "../../inspector-workspace/workspace-model.js";

export default function ProgressSteps({
  request,
  events = [],
  compact = false,
  landing = "",
  label = "Inspection progress",
  waitingText = "Waiting for client",
}) {
  const { steps, closed, waiting } = progressFor(request, events);
  const zone = request.timezone || "America/Toronto";
  const done = steps.filter((s) => s.done).length;
  const summary = `${label}: ${done} of ${steps.length} steps done${
    closed ? ", " + closed : ""
  }`;

  if (compact) {
    const latest = [...steps].reverse().find((s) => s.done);
    return (
      <span className="n-progress-mini">
        <span className="n-progress-bar" role="img" aria-label={summary}>
          {steps.map((s) => (
            <i key={s.key} className={s.done ? "is-done" : ""} />
          ))}
        </span>
        <span className={"n-progress-text" + (closed ? " is-closed" : "")}>
          {closed
            ? closed === "declined"
              ? "Declined"
              : "Cancelled"
            : latest.label +
              (latest.at ? " · " + shortDate(latest.at, zone) : "")}
        </span>
      </span>
    );
  }

  return (
    <ol
      className={"n-progress" + (closed ? " is-closed" : "")}
      aria-label={summary}
    >
      {steps.map((s, i) => {
        const current = !closed && !s.done && (i === 0 || steps[i - 1].done);
        return (
          <li
            key={s.key}
            className={
              (s.done ? "is-done" : current ? "is-current" : "") +
              (landing === s.key ? " is-landing" : "")
            }
          >
            <span className="n-progress-dot" aria-hidden="true">
              {s.done ? <Check size={14} strokeWidth={3} /> : i + 1}
            </span>
            <span className="n-progress-label">{s.label}</span>
            <span className="n-progress-date">
              {s.done && s.at
                ? shortDate(s.at, zone)
                : current
                  ? waiting
                    ? waitingText
                    : "Next"
                  : ""}
            </span>
          </li>
        );
      })}
      {closed && (
        <li className="n-progress-closed">
          <span className="n-progress-dot" aria-hidden="true">
            <X size={14} strokeWidth={3} />
          </span>
          <span className="n-progress-label">
            {closed === "declined" ? "Declined" : "Cancelled"}
          </span>
        </li>
      )}
    </ol>
  );
}
