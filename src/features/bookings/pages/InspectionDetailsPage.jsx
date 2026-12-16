/*
INSPECTION DETAILS PAGE (/inspector/inspections/<id>): one request or
inspection, inside the inspector's app frame. The page itself is
components/InspectorRequest.jsx.
*/
import "../styles/bookings.css";
import React, { useEffect, useState } from "react";
import { bookingError } from "../services/booking-service.js";
import InspectorRequest from "../components/InspectorRequest.jsx";
import { service } from "../services/api.js";
import InspectorShell from "../../inspector-workspace/InspectorShell.jsx";
import { openPage } from "../../../lib/navigation.js";

export default function InspectionDetailsPage({
  id,
  user,
  api = service,
  navigate = openPage,
  logout,
  preview = false,
}) {
  const [request, setRequest] = useState(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    setLoading(true);
    setRequest(null);
    setError("");
    api
      .getRequest(id)
      .then((row) => {
        if (!live) return;
        if (row?.inspector_id === user.id) setRequest(row);
        else
          setError("This inspection is unavailable or you don't have access.");
      })
      .catch((e) => live && setError(bookingError(e)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [id, user.id, api]);
  useEffect(() => {
    if (request) document.title = `${request.details.address} | NIDEL Inspect`;
  }, [request]);
  const back = preview ? "/dev/inspector-requests" : "/inspector/requests";
  return (
    <InspectorShell
      user={user}
      name={user.name}
      active="requests"
      go={navigate}
      preview={preview}
      onLogout={logout}
    >
      <main className="n-main" id="main">
        {loading ? (
          <div className="ir" role="status" aria-label="Loading">
            <span className="n-skeleton" style={{ height: 40, width: "60%" }} />
            <span className="n-skeleton" style={{ height: 92 }} />
            <span className="n-skeleton" style={{ height: 160 }} />
          </div>
        ) : error ? (
          <div className="n-empty">
            <h3>We couldn't open this inspection</h3>
            <p>{error}</p>
            <a className="n-btn" href={back}>
              Back to requests
            </a>
          </div>
        ) : (
          request && (
            <InspectorRequest
              key={request.id}
              request={request}
              user={user}
              api={api}
              onChange={setRequest}
              backHref={back}
              go={navigate}
            />
          )
        )}
      </main>
    </InspectorShell>
  );
}
