/*
DESIGN PREVIEWS (development only): the inspector's request page, the public
booking page, the booking form and the client's private page, with sample
data. Nothing is saved or sent.
  /dev/inspector-request?id=…   one request (ids in inspector-workspace/preview-data.js)
  /dev/public-profile           an inspector's booking page
  /dev/book                     the booking form
  /dev/guest-request?status=…   the client's private page (requested, confirmed, completed, declined)
*/
import React, { lazy, Suspense } from "react";
import InspectionDetailsPage from "../features/bookings/pages/InspectionDetailsPage.jsx";
import { previewBookingService } from "../features/inspector-workspace/preview-data.js";

const PublicPreview = lazy(() =>
  import("../features/bookings/dev/GuestPreviews.jsx").then((m) => ({
    default: m.PublicProfilePreview,
  })),
);
const BookPreview = lazy(() =>
  import("../features/bookings/dev/GuestPreviews.jsx").then((m) => ({
    default: m.BookingPreview,
  })),
);
const GuestPagePreview = lazy(() =>
  import("../features/bookings/dev/GuestPreviews.jsx").then((m) => ({
    default: m.GuestRequestPreview,
  })),
);

const api = previewBookingService();
const user = {
  id: "preview",
  name: "Alex Morgan",
  email: "alex@morganinspections.example",
  role: "inspector",
};

export default function DevPreviews({ path, navigate }) {
  const query = new URLSearchParams(location.search);
  let page = <p style={{ padding: 24 }}>No preview at {path}.</p>;
  if (path === "/dev/inspector-request")
    page = (
      <InspectionDetailsPage
        key={query.get("id")}
        id={query.get("id") || "a0000000-0000-4000-8000-000000000001"}
        user={user}
        api={api}
        navigate={navigate}
        logout={() => navigate("/")}
        preview
      />
    );
  if (path === "/dev/public-profile")
    page = <PublicPreview navigate={navigate} />;
  if (path === "/dev/book") page = <BookPreview navigate={navigate} />;
  if (path === "/dev/guest-request")
    page = <GuestPagePreview status={query.get("status") || "confirmed"} />;
  return <Suspense fallback={<p>Loading preview…</p>}>{page}</Suspense>;
}
