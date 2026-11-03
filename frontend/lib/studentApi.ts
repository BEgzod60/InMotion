/**
 * Student-facing API types and calls.
 *
 * Authentication lives in `lib/authClient` — the session is an HttpOnly
 * cookie, so there is no token for this module to store or pass around.
 */

export { api, apiUpload, ApiError, logout, providers, startGoogle } from "@/lib/authClient";
export type { AuthProviders } from "@/lib/authClient";

// ---- types mirroring the backend schemas ----

export interface UserOut {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  avatar_url: string | null;
  role: string;
  language: string;
  points: number;
  /** Subscription plan; absent until the backend provides one. */
  plan?: "pro" | "premium" | null;
  /** When the paid plan ends (ISO), if one is active. */
  plan_expires_at?: string | null;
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
  /** Decided by the server per module; "none" hides the calculator entirely. */
  calculator: "none" | "basic" | "graphing";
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
