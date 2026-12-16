/*
LOCAL TESTING TOOLS: the "Fill sample data" and "Replace with test data" buttons.
They show only when the app runs on this computer (localhost / 127.0.0.1), with
`npm run dev` or `npm run preview`, for every signed-in inspector and every guest.
On the live site (any other address) they never appear, and their sample data and
photos are never downloaded.
*/
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function isLocalhost(host) {
  const name =
    host ?? (typeof window === "undefined" ? "" : window.location.hostname);
  return LOCAL_HOSTS.has(name) || name.endsWith(".localhost");
}

export const showTestTools = () => isLocalhost();
