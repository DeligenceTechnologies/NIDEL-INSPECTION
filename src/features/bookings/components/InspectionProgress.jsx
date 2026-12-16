/*
CLIENT-OFF: this file belongs to client accounts, which are switched off while
NIDEL is inspector-only. Nothing opens it now (see src/app/AppRouter.jsx);
it is kept unchanged so client accounts can come back later.
Inspectors use features/bookings/components/InspectorRequest.jsx and
features/inspector-workspace/InspectorWorkspace.jsx instead.
*/
/*
INSPECTION PROGRESS (client view): where the booking is, in simple steps:
Requested → Confirmed → Inspection → Report ready → All done (→ Review once
the client's review is loaded, see features/reviews).
*/
import React from "react";
import { Check } from "lucide-react";
import { progressSteps } from "../model/booking-model.js";

export default function InspectionProgress({ request: r }) {
  if (["cancelled", "declined"].includes(r.status))
    return (
      <p className="bk-progress-closed" role="status">
        This request was {r.status === "declined" ? "declined" : "cancelled"}.
        See Messages & activity for the reason.
      </p>
    );
  const { steps, current } = progressSteps(r);
  return (
    <ol
      className={"bk-progress" + (steps.length > 5 ? " has-6" : "")}
      aria-label="Inspection progress"
    >
      {steps.map((s, i) => (
        <li
          key={s.label}
          className={s.done ? "is-done" : i === current ? "is-current" : ""}
          aria-current={i === current ? "step" : undefined}
        >
          <span className="bk-progress-dot" aria-hidden="true">
            {s.done ? <Check size={14} /> : i + 1}
          </span>
          <span>
            <strong>{s.label}</strong>
            <small>{s.note}</small>
          </span>
        </li>
      ))}
    </ol>
  );
}
