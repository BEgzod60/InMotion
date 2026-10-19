const TOKEN_KEY = "upscore_student_token";

export function getStudentToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStudentToken(token: string): void {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearStudentToken(): void {
  window.localStorage.removeItem(TOKEN_KEY);
}

/** Clears the local token and revokes the server-side session. */
export async function logout(): Promise<void> {
  try {
    await fetch("/api/v1/auth/logout", { method: "POST" });
  } catch {
    // signing out locally still matters if the request fails
  }
  clearStudentToken();
}

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Access tokens last 15 minutes; a full mock runs 134. When one expires
 * mid-module the httpOnly refresh cookie buys a new one silently, so the
 * student never gets bounced to the login screen mid-question.
 *
 * Concurrent 401s share one in-flight refresh — autosave can have several
 * requests in the air at once, and they must not each start their own
 * rotation (the loser would present an already-rotated token and get the
 * whole session revoked).
 */
let refreshInFlight: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch("/api/v1/auth/refresh", { method: "POST" });
        if (!res.ok) return false;
        const data = await res.json();
        setStudentToken(data.access_token);
        return true;
      } catch {
        return false;
      } finally {
        // allow the next 401 to try again
        window.setTimeout(() => {
          refreshInFlight = null;
        }, 0);
      }
    })();
  }
  return refreshInFlight;
}

function send(path: string, init?: RequestInit): Promise<Response> {
  const token = getStudentToken();
  return fetch(`/api/v1${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  });
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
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
      // not JSON — keep raw text
    }
    throw new ApiError(res.status, message);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

// ---- types mirroring the backend schemas ----

export interface UserOut {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  role: string;
  language: string;
  points: number;
}

export interface TestOut {
  id: string;
  name: string;
  status: string;
  price_type: string;
}

export interface AttemptOut {
  id: string;
  test_id: string;
  status: string;
  started_at: string;
  finished_at: string | null;
  score_rw: number | null;
  score_math: number | null;
}

export interface AttemptListItem extends AttemptOut {
  test_name: string;
  awaiting_break: boolean;
}

export interface QuestionOut {
  id: string;
  order: number;
  type: "mcq" | "spr";
  passage: string | null;
  prompt: string;
  options: Record<string, string>;
  /** Figure URLs referenced from the text as [IMG_1], [IMG_2], ... */
  images: string[];
}

export interface AnswerOut {
  question_id: string;
  value: string | null;
  marked: boolean;
  eliminated_options: string[];
  highlights: Highlight[];
  time_spent_ms: number;
  visits: number;
  answer_changes: number;
}

export interface Highlight {
  start: number;
  end: number;
  color: string;
  note?: string;
}

export interface ModuleSessionOut {
  id: string;
  module_id: string;
  started_at: string;
  deadline: string;
  submitted_at: string | null;
}

export interface CurrentModuleOut {
  attempt: AttemptOut;
  module_session: ModuleSessionOut;
  section: "rw" | "math";
  stage: number;
  questions: QuestionOut[];
  answers: AnswerOut[];
  server_now: string;
}

export interface SubmitModuleOut {
  module_session: ModuleSessionOut;
  correct_count: number;
  total_questions: number;
  attempt_status: string;
  awaiting_break: boolean;
  next_section: string | null;
}

export interface ResultQuestion {
  question_id: string;
  order: number;
  section: "rw" | "math";
  stage: number;
  type: string;
  prompt: string;
  options: Record<string, string>;
  images: string[];
  correct_answer: string;
  student_answer: string | null;
  correct: boolean;
  marked: boolean;
  time_spent_ms: number;
  median_time_ms: number | null;
  explanation_uz: string | null;
}

export interface ResultOut {
  attempt: AttemptOut;
  test_name: string;
  total_score: number | null;
  questions: ResultQuestion[];
  pacing: {
    slow_questions: ResultQuestion[];
    rushed_questions: ResultQuestion[];
    advice: string | null;
  };
}
