/*
APP ROUTER: chooses the page for each web address, restores the signed-in
account and sends inspectors to their workspace. Read this first after
src/main.jsx. Development-only previews (/dev/...) are listed here too.
Permissions are enforced by the database; these redirects only guide navigation.

NIDEL is for inspectors. Clients don't have accounts: they open an inspector's
booking page (/inspectors/<id>), book (/inspectors/<id>/book) and follow their
inspection from the private link in their emails (/r/<token>).
Everything that belonged to client accounts is kept in the code but switched
off; search for CLIENT-OFF to find it.
*/
import React, { useState, useEffect, lazy, Suspense } from "react";
import "../features/accounts/auth.css";
import Brand from "../features/accounts/Brand.jsx";
import AccountPage from "../features/accounts/AccountPage.jsx";
// CLIENT-OFF: client dashboard and client inspection page (no client accounts).
// import ClientWorkspace from "../features/bookings/pages/ClientWorkspace.jsx";
// import ClientInspectionPage from "../features/bookings/pages/ClientInspectionPage.jsx";
import PublicInspector from "../features/bookings/pages/PublicInspectorPage.jsx";
import { showThemeOn } from "../features/themes/theme-store.js";
import { api, watchAccount } from "../lib/supabase.js";

// Inspector screens load only when an inspector opens them, so the homepage
// and the client's booking pages download much less.
const InspectionDetailsPage = lazy(
  () => import("../features/bookings/pages/InspectionDetailsPage.jsx"),
);
const InspectorProfile = lazy(
  () => import("../features/inspector-profile/InspectorProfile.jsx"),
);
const InspectorWorkspace = lazy(
  () => import("../features/inspector-workspace/InspectorWorkspace.jsx"),
);
const AlertsPage = lazy(
  () => import("../features/notifications/AlertsPage.jsx"),
);
// The booking form and the client's private page load only when opened.
const GuestBooking = lazy(
  () => import("../features/bookings/pages/GuestBookingPage.jsx"),
);
const GuestRequest = lazy(
  () => import("../features/bookings/pages/GuestRequestPage.jsx"),
);
const DevPreviews = import.meta.env.DEV
  ? lazy(() => import("./DevPreviews.jsx"))
  : null;
// CLIENT-OFF: the client dashboard preview (/dev/client-dashboard).
// const BookingPreview = import.meta.env.DEV
//   ? lazy(() => import("../features/bookings/dev/BookingPreview.jsx"))
//   : null;
const ReportPreview = import.meta.env.DEV
  ? lazy(() => import("../features/inspection-report/dev/ReportPreview.jsx"))
  : null;
const CapturePreview = import.meta.env.DEV
  ? lazy(() =>
      import("../features/inspection-report/dev/ReportPreview.jsx").then(
        (m) => ({
          default: m.CapturePreview,
        }),
      ),
    )
  : null;
// The report page and camera flow load only when an inspector opens them.
const ReportPage = lazy(
  () => import("../features/inspection-report/ReportRoutes.jsx"),
);
const CaptureRoute = lazy(() =>
  import("../features/inspection-report/ReportRoutes.jsx").then((m) => ({
    default: m.CaptureRoute,
  })),
);

const UUID = "[0-9a-f-]{36}";
const INSPECTOR_VIEWS = {
  "/dashboard/inspector": "home",
  "/inspector/requests": "requests",
  "/inspector/calendar": "calendar",
  "/inspector/booking-page": "profile",
  "/inspector/settings": "account",
  "/inspector/reviews": "reviews",
};
const PREVIEW_VIEWS = {
  "/dev/inspector-dashboard": "home",
  "/dev/inspector-requests": "requests",
  "/dev/inspector-calendar": "calendar",
  "/dev/inspector-booking-page": "profile",
  "/dev/inspector-settings": "account",
  "/dev/inspector-reviews": "reviews",
};

// The button in an alert email opens one inspection. Someone who has to log in
// first is taken back to that inspection afterwards (same browser tab).
const RETURN_KEY = "nidel.returnTo";
const returnable = (p) =>
  new RegExp(`^/inspector/inspections/${UUID}$`, "i").test(p);
// CLIENT-OFF: clients could also return to /client/inspections/<id>:
// /^\/(client|inspector)\/inspections\/[0-9a-f-]{36}$/i
function rememberReturn(p) {
  try {
    if (returnable(p)) sessionStorage.setItem(RETURN_KEY, p);
  } catch {
    // Storage blocked (private mode): the person lands on their workspace.
  }
}
function takeReturn(user) {
  try {
    const p = sessionStorage.getItem(RETURN_KEY) || "";
    sessionStorage.removeItem(RETURN_KEY);
    return returnable(p) && user.role === "inspector" ? p : "";
  } catch {
    return "";
  }
}

// Where an address must send the person instead, or "" to stay: signed-out
// visitors go to login, and inspectors go to their workspace.
function redirectFor(path, user, failure) {
  const protectedRoute =
    path.startsWith("/dashboard") || path.startsWith("/inspector/");
  // CLIENT-OFF: client pages were protected too: path.startsWith("/client/")
  if (user && ["/login", "/signup", "/auth/callback"].includes(path))
    return user.role === "inspector" ? "/inspector/start" : "/account-closed";
  // CLIENT-OFF: client accounts went to "/dashboard/client".
  if (user && user.role !== "inspector" && protectedRoute)
    return "/account-closed";
  if (user && path.startsWith("/dashboard") && path !== "/dashboard/inspector")
    return "/dashboard/inspector";
  if (!user && protectedRoute && !failure) return "/login";
  return "";
}

const Loading = ({ text }) => (
  <div className="auth-loading" role="status">
    <Brand />
    <p>{text}</p>
  </div>
);

function Routes({ Home }) {
  const [path, setPath] = useState(location.pathname),
    [user, setUser] = useState(null),
    [loading, setLoading] = useState(true),
    [failure, setFailure] = useState("");
  // Update the address without a full reload. replace avoids an extra Back-button entry.
  const navigate = (to, replace = false) => {
    history[replace ? "replaceState" : "pushState"]({}, "", to);
    setPath(to.split("?")[0].split("#")[0]);
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    // Follow browser Back/Forward changes. The effect also restores and watches the account session.
    const pop = () => setPath(location.pathname);
    window.addEventListener("popstate", pop);
    let live = true,
      revision = 0;
    // Ignore outdated responses using revision; live prevents state updates after this component is removed.
    const refresh = () => {
      const current = ++revision;
      api("me")
        .then((r) => {
          if (live && current === revision) {
            setUser(r.user);
            setFailure("");
          }
        })
        .catch((e) => {
          if (live && current === revision) {
            setUser(null);
            setFailure(e.message);
          }
        })
        .finally(() => {
          if (live && current === revision) setLoading(false);
        });
    };
    refresh();
    const unwatch = watchAccount(refresh);
    return () => {
      live = false;
      unwatch();
      window.removeEventListener("popstate", pop);
    };
  }, []);
  // Public pages never wait for the account; protected screens require login.
  const publicPage =
    path === "/" ||
    path === "/alerts" ||
    path.startsWith("/inspectors/") ||
    path.startsWith("/r/") ||
    path.startsWith("/dev/");
  const redirect =
    loading || publicPage ? "" : redirectFor(path, user, failure);
  useEffect(() => {
    if (!redirect) return;
    if (redirect.startsWith("/login")) rememberReturn(path);
    navigate(redirect, true);
  }, [redirect, path]);
  // The colour theme chosen in the profile menu (never on public pages).
  useEffect(() => showThemeOn(path), [path]);
  useEffect(() => {
    if (path === "/login") document.title = "Log in | NIDEL Inspect";
    else if (path === "/signup")
      document.title = "Create your inspector account | NIDEL Inspect";
    else if (path === "/alerts")
      document.title = "Email alerts | NIDEL Inspect";
  }, [path]);
  // After signing in, inspectors start at profile setup (or their workspace).
  const authenticated = (u) => {
    setUser(u);
    navigate(
      takeReturn(u) ||
        (u.role === "inspector" ? "/inspector/start" : "/account-closed"),
      true,
    );
  };
  const logout = async () => {
    await api("logout", {});
    setUser(null);
    navigate("/login", true);
  };

  // PUBLIC PAGES (no account needed)
  if (path === "/") return <Home />;
  const profileMatch = path.match(
    new RegExp(`^/inspectors/(${UUID})(/book)?/?$`, "i"),
  );
  if (profileMatch && !profileMatch[2])
    return <PublicInspector id={profileMatch[1]} navigate={navigate} />;
  if (profileMatch)
    return (
      <Suspense fallback={<Loading text="Opening the booking form…" />}>
        <GuestBooking id={profileMatch[1]} navigate={navigate} />
      </Suspense>
    );
  const guestMatch = path.match(new RegExp(`^/r/(${UUID})/?$`, "i"));
  if (guestMatch)
    return (
      <Suspense fallback={<Loading text="Opening your inspection…" />}>
        <GuestRequest token={guestMatch[1]} />
      </Suspense>
    );
  // The "turn off" link in alert emails: no login needed.
  if (path === "/alerts") return <AlertsPage />;

  // DESIGN PREVIEWS (development only, sample data)
  if (import.meta.env.DEV && PREVIEW_VIEWS[path])
    return (
      <InspectorWorkspace
        key={"preview-" + path}
        preview
        view={PREVIEW_VIEWS[path]}
        user={{
          id: "preview",
          name: "Alex Morgan",
          email: "alex@morganinspections.example",
          role: "inspector",
        }}
        navigate={navigate}
        logout={() => navigate("/")}
      />
    );
  if (import.meta.env.DEV && path === "/dev/inspector-profile")
    return (
      <InspectorProfile
        preview
        initialStep={Math.max(
          0,
          Math.min(
            5,
            Number(new URLSearchParams(location.search).get("step")) || 0,
          ),
        )}
        user={{
          id: "preview",
          name: "",
          email: "preview@example.test",
          role: "inspector",
        }}
        onExit={() => navigate("/dev/inspector-booking-page")}
      />
    );
  if (import.meta.env.DEV && path === "/dev/report-builder")
    return (
      <Suspense fallback={<p>Loading preview…</p>}>
        <ReportPreview navigate={navigate} />
      </Suspense>
    );
  if (import.meta.env.DEV && path === "/dev/report-capture")
    return (
      <Suspense fallback={<p>Loading preview…</p>}>
        <CapturePreview navigate={navigate} />
      </Suspense>
    );
  // CLIENT-OFF: /dev/client-dashboard showed the client workspace preview.
  // if (import.meta.env.DEV && path === "/dev/client-dashboard")
  //   return (
  //     <Suspense fallback={<p>Loading preview…</p>}>
  //       <BookingPreview />
  //     </Suspense>
  //   );
  if (import.meta.env.DEV && path.startsWith("/dev/"))
    return (
      <Suspense fallback={<p>Loading preview…</p>}>
        <DevPreviews path={path} navigate={navigate} />
      </Suspense>
    );

  // SIGNED-IN PAGES: wait for the session first. While a redirect is on its
  // way, show the loading screen rather than the wrong page for a moment.
  if (loading || redirect) return <Loading text="Opening NIDEL…" />;
  if (failure)
    return (
      <div className="auth-loading">
        <Brand />
        <p role="alert">{failure}</p>
        <button className="n-btn" onClick={() => location.reload()}>
          Try again
        </button>
      </div>
    );
  if (path === "/account-closed")
    return (
      <div className="auth-loading">
        <Brand />
        <h1>Client accounts are closed</h1>
        <p>
          You don't need an account any more. Your inspector emails you every
          update, with a private link to your inspection and your report.
        </p>
        {user && (
          <button className="n-btn is-secondary" onClick={logout}>
            Log out
          </button>
        )}
      </div>
    );
  const detail = path.match(
    new RegExp(`^/inspector/inspections/(${UUID})(/report|/capture)?$`, "i"),
  );
  if (detail && user?.role === "inspector" && !detail[2])
    return (
      <InspectionDetailsPage
        id={detail[1]}
        user={user}
        navigate={navigate}
        logout={logout}
      />
    );
  // CLIENT-OFF: a client's own inspection page.
  // if (/^\/client\/inspections\/[0-9a-f-]{36}$/i.test(path) && user?.role === "client")
  //   return <ClientInspectionPage id={path.split("/")[3]} user={user} />;
  if (detail && user?.role === "inspector" && detail[2] === "/report")
    return (
      <Suspense fallback={<Loading text="Opening the report…" />}>
        <ReportPage id={detail[1]} user={user} navigate={navigate} />
      </Suspense>
    );
  if (detail && user?.role === "inspector" && detail[2] === "/capture")
    return (
      <Suspense fallback={<Loading text="Opening the camera…" />}>
        <CaptureRoute id={detail[1]} user={user} navigate={navigate} />
      </Suspense>
    );
  if (path === "/inspector/profile" && user?.role === "inspector")
    return (
      <InspectorProfile
        user={user}
        initialStep={Math.max(
          0,
          Math.min(
            5,
            Number(new URLSearchParams(location.search).get("step")) || 0,
          ),
        )}
        onExit={() => navigate("/dashboard/inspector")}
      />
    );
  if (
    user?.role === "inspector" &&
    (INSPECTOR_VIEWS[path] || path === "/inspector/start")
  )
    return (
      <InspectorWorkspace
        key={path === "/inspector/start" ? "entry" : user.id}
        user={user}
        gate={path === "/inspector/start"}
        view={INSPECTOR_VIEWS[path] || "home"}
        navigate={navigate}
        logout={logout}
      />
    );
  // CLIENT-OFF: any other /dashboard address opened the client workspace.
  // if (path.startsWith("/dashboard") && user)
  //   return <ClientWorkspace user={user} logout={logout} />;
  if (path === "/auth/callback")
    return (
      <div className="auth-loading">
        <Brand />
        <h1>Return to your account</h1>
        <p>
          The email link may have expired or was opened in another browser. Try
          logging in if your email is already confirmed.
        </p>
        <a className="n-btn" href="/login">
          Go to login
        </a>
      </div>
    );
  if (!["/login", "/signup"].includes(path))
    return (
      <div className="auth-loading">
        <Brand />
        <h1>Page not found</h1>
        <a className="n-btn is-secondary" href="/">
          Back to home
        </a>
      </div>
    );
  return (
    <AccountPage
      key={path}
      signup={path === "/signup"}
      authenticated={authenticated}
      navigate={navigate}
    />
  );
}

// One loading screen for every page that downloads when opened.
export function AppRouter(props) {
  return (
    <Suspense fallback={<Loading text="Opening NIDEL…" />}>
      <Routes {...props} />
    </Suspense>
  );
}
