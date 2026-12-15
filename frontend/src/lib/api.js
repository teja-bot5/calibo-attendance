// The one API client. Every request goes through here so the token, sign-out on 401 and error
// messages behave the same everywhere.
//   GET errors are thrown for the screen to show as an error state.
//   Writes (POST/PUT/PATCH/DELETE) also raise a toast unless the caller passes `quiet: true`
//   (forms that show the error inline next to the field pass quiet).
// In production set VITE_API_URL to the API's URL (e.g. https://calibo-attendance-api.onrender.com).
const BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const TOKEN_KEY = "calibo.token";

export const tokenStore = {
  get: () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set: (t) => { try { localStorage.setItem(TOKEN_KEY, t); } catch { /* private mode */ } },
  clear: () => { try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } },
};

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

let onUnauthorized = () => {};
let onError = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };
export const setErrorHandler = (fn) => { onError = fn; };

function buildUrl(path, params) {
  const url = new URL(BASE + path, window.location.origin);
  if (params) Object.entries(params).forEach(([k, v]) => v != null && v !== "" && url.searchParams.set(k, v));
  return url;
}

function authHeaders() {
  const token = tokenStore.get();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function send(url, init, { quiet, method }) {
  let res;
  try {
    res = await fetch(url, init);
  } catch {
    const err = new ApiError(0, "Can't reach the server. Check your internet and try again.");
    if (method !== "GET" && !quiet) onError(err);
    throw err;
  }
  if (res.ok) return res;
  const data = await res.json().catch(() => null);
  // An expired session signs out; a wrong password on the sign-in form is just a wrong password.
  const err = new ApiError(res.status, readableError(data, res.status), data?.details);
  if (res.status === 401 && init.headers.Authorization) onUnauthorized(err.message);
  if (method !== "GET" && !quiet && res.status !== 401) onError(err);
  throw err;
}

export async function api(path, { method = "GET", body, params, quiet = false, form } = {}) {
  const headers = { Accept: "application/json", ...authHeaders() };
  let payload;
  if (form) payload = form; // FormData: the browser sets the multipart boundary
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await send(buildUrl(path, params), { method, headers, body: payload }, { quiet, method });
  if (res.status === 204) return null;
  return res.json().catch(() => null);
}

/** Download a file the API builds (CSV / Excel). Uses the filename the server sends. */
export async function download(path, params, fallbackName = "report") {
  const res = await send(buildUrl(path, params), { method: "GET", headers: authHeaders() }, { quiet: true, method: "GET" });
  const blob = await res.blob();
  const cd = res.headers.get("Content-Disposition") || "";
  const name = /filename="?([^";]+)"?/.exec(cd)?.[1] || `${fallbackName}.${params?.format || "csv"}`;
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
  return name;
}

function readableError(data, status) {
  const d = data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d) && d.length) {
    // FastAPI validation errors: [{loc: [...], msg}]
    const first = d[0];
    const field = first.loc?.filter((x) => x !== "body").join(" ");
    const msg = String(first.msg || "").replace(/^Value error, /, "");
    return field ? `${field.replace(/_/g, " ")}: ${msg}` : msg;
  }
  if (status === 404) return "Not found. It may have been removed.";
  if (status >= 500) return "Something went wrong on our side. Try again in a minute.";
  return "That didn't work. Try again.";
}
