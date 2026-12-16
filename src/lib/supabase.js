/*
SUPABASE CONNECTION: Shared by account and inspector services.
Vite exposes VITE_ variables to browser code, including the publishable key.
Never use a service-role or secret key in these frontend settings.
*/
import { createClient } from "@supabase/supabase-js";
import { createAccountService } from "../features/accounts/account-service.js";
// Read settings from the environment, such as .env.local. ?. safely handles a missing value.
const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
// Check expected setting formats. This does not prove the server, tables or permissions work.
export const supabaseReady = Boolean(
  url &&
  /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) &&
  key?.startsWith("sb_publishable_") &&
  !key.includes("REPLACE_ME"),
);
// Create one client: persist sessions, refresh tokens and process email links using PKCE.
export const supabase = supabaseReady
  ? createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce",
      },
    })
  : null;
const service = supabase
  ? createAccountService(supabase, window.location.origin)
  : null;
// Shared account entry point. Without settings, show a signed-out state but reject account actions.
export async function api(path, data) {
  if (!service) {
    if (path === "me") return { user: null };
    throw new Error(
      "Supabase is not connected yet. Complete project setup before creating an account.",
    );
  }
  return service(path, data);
}
// Watch authentication changes and return a cleanup function for React to call when leaving the component.
export function watchAccount(onChange) {
  if (!supabase) return () => {};
  // Defer queries until the Auth callback releases its lock.
  // Only when the signed-in person changes: the first restore is done by the
  // caller, and token refreshes (hourly, and when the tab comes back) change nothing.
  let timer, last;
  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((event, session) => {
    const id = session?.user?.id || null;
    if (event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") {
      last = id;
      return;
    }
    if (event !== "USER_UPDATED" && id === last) return;
    last = id;
    clearTimeout(timer);
    timer = setTimeout(onChange, 0);
  });
  return () => {
    clearTimeout(timer);
    subscription.unsubscribe();
  };
}
