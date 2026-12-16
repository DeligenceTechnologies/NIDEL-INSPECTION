/*
NIDEL Inspect LOGO: the mark (a house with a check, on a tile in the theme's
brand colour: navy with a brass check in Blueprint, crimson in Brick) and the
"NIDEL Inspect" wordmark. Used in the app frame, account pages, public pages
and loading screens. The same mark (Blueprint colours) is drawn in
public/icons for the app icon.
*/
import React from "react";

export function LogoMark({ size = 28 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        width="32"
        height="32"
        rx="6"
        style={{ fill: "var(--logo-tile, #00236f)" }}
      />
      <path
        d="M8 15.2 16 8.5l8 6.7V24a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 8 24z"
        fill="none"
        stroke="#fff"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="m12.3 18.4 2.6 2.6 4.9-5.3"
        fill="none"
        style={{ stroke: "var(--logo-check, #ffb68e)" }}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="n-brand-name">
      NIDEL<span>Inspect</span>
    </span>
  );
}

export default function Brand({ href = "/", size = 28, className = "" }) {
  return (
    <a
      href={href}
      className={"n-brand " + className}
      aria-label="NIDEL Inspect home"
    >
      <LogoMark size={size} />
      <Wordmark />
    </a>
  );
}
