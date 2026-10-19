const TOKEN_KEY = "upscore_admin_token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  window.localStorage.removeItem(TOKEN_KEY);
}

/** Clears the local token and revokes the server-side session. */
export async function logout(): Promise<void> {
  try {
    await fetch("/api/v1/auth/logout", { method: "POST" });
  } catch {
    // signing out locally still matters if the request fails
  }
  clearToken();
}

export class AdminApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Shared in-flight refresh, so parallel 401s don't race the rotation. */
let refreshInFlight: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch("/api/v1/auth/refresh", { method: "POST" });
        if (!res.ok) return false;
        setToken((await res.json()).access_token);
        return true;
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

function send(path: string, init?: RequestInit): Promise<Response> {
  const token = getToken();
  return fetch(`/api/v1${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  });
}

export async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res = await send(path, init);

  if (res.status === 401 && !path.startsWith("/auth/")) {
    if (await refreshAccessToken()) {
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
      // backend didn't return JSON — fall back to the raw text above
    }
    throw new AdminApiError(res.status, message);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export async function adminUpload<T>(path: string, formData: FormData): Promise<T> {
  const token = getToken();
  const res = await fetch(`/api/v1${path}`, {
    method: "POST",
    body: formData,
    headers: {
      // No Content-Type here — the browser sets the multipart boundary itself.
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    let message = text || `So'rov xatosi (${res.status})`;
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed.detail === "string") message = parsed.detail;
    } catch {
      // backend didn't return JSON — fall back to the raw text above
    }
    throw new AdminApiError(res.status, message);
  }

  return (await res.json()) as T;
}
