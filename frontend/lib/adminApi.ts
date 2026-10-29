/**
 * Admin API client. Same cookie session as the student side — the admin
 * panel has no separate login and no token of its own; access is decided
 * by the user's role on the server.
 */

import { api, apiUpload, ApiError } from "@/lib/authClient";

export { logout } from "@/lib/authClient";

/** Kept as a distinct name so existing admin pages' catch blocks still work. */
export class AdminApiError extends ApiError {}

export function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  return api<T>(path, init);
}

export function adminUpload<T>(path: string, formData: FormData): Promise<T> {
  return apiUpload<T>(path, formData);
}
