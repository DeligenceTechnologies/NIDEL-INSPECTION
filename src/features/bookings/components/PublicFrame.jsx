/*
FRAME FOR PUBLIC PAGES (no account): the inspector's booking page, the booking
form and the client's private inspection page. A slim yellow bar with the
NIDEL Inspect mark, the page, and a short footer.
*/
import React from "react";
import Brand from "../../accounts/Brand.jsx";
import "../styles/public-pages.css";

export default function PublicFrame({ right, children, footer = true }) {
  return (
    <div className="pf">
      <header className="pf-bar">
        <Brand size={22} />
        {right}
      </header>
      {children}
      {footer && (
        <footer className="pf-foot">
          <span>
            Booking by <strong>NIDEL Inspect</strong>.
          </span>
          <a href="/" className="n-link">
            Are you an inspector?
          </a>
        </footer>
      )}
    </div>
  );
}
