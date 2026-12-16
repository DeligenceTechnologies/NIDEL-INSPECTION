/*
PUBLIC INSPECTOR PAGE (/inspectors/<id>): the booking page an inspector
shares. Anyone can open it and book, without an account.
*/
import "../styles/bookings.css";
import React, { useEffect, useState } from "react";
import { bookingError } from "../services/booking-service.js";
import { ProfessionalProfile } from "../components/PublicProfile.jsx";
import PublicFrame from "../components/PublicFrame.jsx";
import { service } from "../services/api.js";

export default function PublicInspector({ id, navigate }) {
  const [record, setRecord] = useState(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    service
      .directory(id)
      .then((rows) => live && setRecord(rows?.[0] || null))
      .catch((e) => live && setError(bookingError(e)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [id]);
  if (record)
    return (
      <ProfessionalProfile
        record={record}
        onBook={navigate ? () => navigate(`/inspectors/${id}/book`) : undefined}
      />
    );
  return (
    <PublicFrame>
      <main className="pp">
        {loading ? (
          <div className="pp-card" role="status" aria-label="Loading">
            <span className="n-skeleton" style={{ height: 96 }} />
            <span className="n-skeleton" style={{ height: 48 }} />
          </div>
        ) : (
          <div className="n-empty">
            <h3>
              {error
                ? "This page didn't load"
                : "This booking page isn't available"}
            </h3>
            <p>
              {error ||
                "The inspector may have paused their page. Check the link they sent you, or contact them directly."}
            </p>
          </div>
        )}
      </main>
    </PublicFrame>
  );
}
