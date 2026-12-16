/*
SHOW MORE: shows the first few items of a long list and a "Show all" button.
Used for long option lists (services, property types, service areas).

Props
  items       the full list
  limit       how many to show before "Show all" (default 5)
  keep(item)  optional: items to always show, e.g. ones already selected
  children    a function: (visibleItems) => what to draw
  noun        word for the button, e.g. "services" -> "Show all 12 services"
*/
import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

export function visibleItems(items, limit, open, keep) {
  if (open || items.length <= limit) return items;
  return items.filter((item, i) => i < limit || (keep && keep(item)));
}

export default function ShowMore({
  items,
  limit = 5,
  keep,
  noun = "options",
  children,
}) {
  const [open, setOpen] = useState(false);
  const shown = visibleItems(items, limit, open, keep);
  const hidden = items.length - shown.length;
  return (
    <>
      {children(shown)}
      {(hidden > 0 || open) && items.length > limit && (
        <button
          type="button"
          className="n-more"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "Show less" : `Show all ${items.length} ${noun}`}
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      )}
    </>
  );
}
