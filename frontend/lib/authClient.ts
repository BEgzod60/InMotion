/**
 * Cookie-based session client.
 *
 * No token is ever written to localStorage or put in a URL: the browser
 * holds an HttpOnly session cookie and the API reads it. The only value
 * JavaScript touches is the CSRF token, which is readable on purpose and
 * echoed back in a header so a cross-origin page cannot forge a write.
 */

const CSRF_COOKIE = "upscore_csrf";
const CSRF_HEADER = "X-CSRF-Token";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function send(path: string, init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? "GET").toUpperCase();
  const csrf = readCookie(CSRF_COOKIE);

  return fetch(`/api/v1${path}`, {
    ...init,
    // Same-origin in practice (Next proxies /api), but explicit so the
    // session cookie is sent even if the API is hosted separately.
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(UNSAFE.has(method) && csrf ? { [CSRF_HEADER]: csrf } : {}),
      ...init?.headers,
    },
  });
}

/**
 * A 15-minute access cookie cannot carry a 134-minute mock, so an expired
 * one is silently rotated via the refresh cookie. Concurrent 401s share a
 * single in-flight refresh: autosave can have several requests in the air,
 * and each starting its own rotation would make the losers present an
 * already-rotated token and get the whole session revoked.
 */
let refreshInFlight: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch("/api/v1/auth/refresh", {
          method: "POST",
          credentials: "include",
        });
        return res.ok;
      } catch {
        return false;
      } finally {
        window.setTimeout(() => {
          refreshInFlight = null;
        }, 0);
      }
    })();
  }
  return refreshInFlight;
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let res = await send(path, init);

  if (res.status === 401 && !path.startsWith("/auth/")) {
    if (await refreshSession()) {
      res = await send(path, init);
    }
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    let message = text || `So'rov xatosi (${res.status})`;
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed.detail === "string") message = parsed.detail;
    } catch {
      // not JSON — keep the raw text
    }
    throw new ApiError(res.status, message);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const csrf = readCookie(CSRF_COOKIE);
  const res = await fetch(`/api/v1${path}`, {
    method: "POST",
    body: formData,
    credentials: "include",
    headers: {
      // No Content-Type — the browser sets the multipart boundary itself.
      ...(csrf ? { [CSRF_HEADER]: csrf } : {}),
    },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    let message = text || `So'rov xatosi (${res.status})`;
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed.detail === "string") message = parsed.detail;
    } catch {
      // not JSON — keep the raw text
    }
    throw new ApiError(res.status, message);
  }

  return (await res.json()) as T;
}

export async function logout(): Promise<void> {
  try {
    await send("/auth/logout", { method: "POST" });
  } catch {
    // the redirect below still signs the user out of the UI
  }
}

export interface AuthProviders {
  google: boolean;
  telegram: boolean;
  telegram_bot: string | null;
  /** "widget" needs a BotFather domain; "deeplink" works anywhere. */
  telegram_mode: "widget" | "deeplink";
}

export interface TelegramLoginRequest {
  poll_token: string;
  deep_link: string;
  expires_at: string;
}

export interface TelegramLoginStatus {
  status: "pending" | "approved" | "expired" | "unknown";
  user: { id: string; name: string | null } | null;
  next: string | null;
}

export function providers(): Promise<AuthProviders> {
  return api<AuthProviders>("/auth/providers");
}

/** Full-page redirect — the OAuth round trip leaves the SPA and comes back. */
export function startGoogle(next = "/app"): void {
  window.location.href = `/api/v1/auth/google/start?next=${encodeURIComponent(next)}`;
}

/** Starts a Telegram bot deep-link sign-in and returns the t.me link. */
export function startTelegramDeepLink(next = "/app"): Promise<TelegramLoginRequest> {
  return api<TelegramLoginRequest>(
    `/auth/telegram/deep-link?next=${encodeURIComponent(next)}`,
    { method: "POST" }
  );
}

/**
 * Polled until the bot approves. The session cookies are set by this call,
 * so nothing has to be stored on this side.
 */
export function claimTelegramDeepLink(pollToken: string): Promise<TelegramLoginStatus> {
  return api<TelegramLoginStatus>(
    `/auth/telegram/deep-link/claim?poll_token=${encodeURIComponent(pollToken)}`,
    { method: "POST" }
  );
}
