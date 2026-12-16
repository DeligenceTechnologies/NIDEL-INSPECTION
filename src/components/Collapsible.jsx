/*
COLLAPSIBLE GROUP: a heading row that opens and closes its content, with a
short summary on the right (e.g. "2 selected"). Built on <details>, so it
works with the keyboard and screen readers without extra code.
Used for grouped option lists such as the service groups in the profile.
*/
import React from "react";
import { ChevronDown } from "lucide-react";

export default function Collapsible({
  title,
  summary,
  defaultOpen = false,
  children,
}) {
  return (
    <details className="n-collapsible" open={defaultOpen || undefined}>
      <summary>
        <span className="n-collapsible-title">{title}</span>
        {summary && <span className="n-collapsible-summary">{summary}</span>}
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <div className="n-collapsible-body">{children}</div>
    </details>
  );
}
