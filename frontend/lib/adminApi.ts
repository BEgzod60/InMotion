/**
 * Admin API client. Same cookie session as the student side — the admin
 * panel has no separate login and no token of its own; access is decided
 * by the user's role on the server.
 */

import { api, apiUpload, ApiError } from "@/lib/authClient";

export { logout } from "@/lib/authClient";

/**
 * Admin pages catch `AdminApiError`, but `api()` throws `ApiError`. They used
 * to be two different classes, so `instanceof AdminApiError` was never true
 * and every server message ("Bu slug band", "Test topilmadi", …) was replaced
 * by a generic fallback. One alias keeps the existing catch blocks working.
 */
export const AdminApiError = ApiError;
export type AdminApiError = ApiError;

/** The message to show for any thrown value. */
export function errorMessage(e: unknown, fallback = "Noma'lum xatolik"): string {
  return e instanceof ApiError ? e.message : fallback;
}

export function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  return api<T>(path, init);
}

export function adminUpload<T>(path: string, formData: FormData): Promise<T> {
  return apiUpload<T>(path, formData);
}
