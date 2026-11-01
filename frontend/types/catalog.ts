/** Mirrors app/schemas/catalog.py on the backend. */

export interface NavItem {
  key: string;
  label: string;
  icon: string;
  kind: "static" | "category" | "language" | "part";
  slug: string | null;
  badge: string | null;
  /** Hex colour; a category with one is highlighted as a separate menu entry. */
  accent: string | null;
  children: NavItem[];
}

export interface NavigationOut {
  items: NavItem[];
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  icon: string;
  accent: string | null;
  parent_id: string | null;
  order: number;
  is_active: boolean;
  show_in_nav: boolean;
  exam_count?: number;
  course_count?: number;
  children?: Category[];
}

export interface Language {
  id: string;
  code: string;
  name: string;
  native_name: string | null;
  flag: string | null;
  category_id: string | null;
  order: number;
  is_active: boolean;
}

export interface ExamCard {
  id: string;
  name: string;
  description: string | null;
  category_id: string | null;
  category_name: string | null;
  category_slug: string | null;
  language_id: string | null;
  language_name: string | null;
  level: string;
  price_type: string;
  cover_image_url: string | null;
  question_count: number;
  duration_minutes: number;
  attempts_count: number;
}

export interface CourseCard {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  cover_image_url: string | null;
  level: string;
  price_type: string;
  category_id: string | null;
  category_name: string | null;
  language_id: string | null;
  language_name: string | null;
  lesson_count: number;
  total_minutes: number;
  is_published: boolean;
  progress_percent: number | null;
}

export interface Lesson {
  id: string;
  title: string;
  video_url: string | null;
  duration_minutes: number;
  order: number;
  is_free: boolean;
}

export interface CourseModule {
  id: string;
  title: string;
  order: number;
  lessons: Lesson[];
}

export interface CourseDetail extends CourseCard {
  modules: CourseModule[];
  completed_lesson_ids: string[];
  last_lesson_id: string | null;
}

export interface DashboardStats {
  completed_exams: number;
  average_score: number | null;
  best_score: number | null;
  best_score_test: string | null;
  best_score_category: string | null;
  total_test_seconds: number;
  questions_answered: number;
  accuracy_percent: number | null;
  points: number;
  streak_days: number;
}

export interface ContinueExam {
  attempt_id: string;
  test_id: string;
  test_name: string;
  status: string;
  awaiting_break: boolean;
  started_at: string;
  answered: number;
  total: number;
}

export interface ContinueCourse {
  course_id: string;
  slug: string;
  title: string;
  cover_image_url: string | null;
  progress_percent: number;
  next_lesson_id: string | null;
  next_lesson_title: string | null;
}

export interface ContinueOut {
  exams: ContinueExam[];
  courses: ContinueCourse[];
}

export interface AdminUser {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  role: string;
  language: string;
  points: number;
  created_at: string;
  attempts_count: number;
  completed_count: number;
  best_score: number | null;
}

export interface AdminResult {
  attempt_id: string;
  user_id: string;
  user_name: string | null;
  test_id: string;
  test_name: string;
  status: string;
  started_at: string;
  finished_at: string | null;
  score_rw: number | null;
  score_math: number | null;
  total_score: number | null;
}

export interface AdminTest {
  id: string;
  name: string;
  status: string;
  price_type: string;
  category_id: string | null;
  language_id: string | null;
  description: string | null;
  instructions: string | null;
  level: string;
  cover_image_url: string | null;
  created_at: string;
}

/** A row of the admin tests table (TestListItemOut). */
export interface AdminTestRow extends AdminTest {
  question_count: number;
  attempts_count: number;
}

export interface AdminDashboard {
  users_total: number;
  signups_today: number;
  mocks_started_today: number;
  mocks_completed_today: number;
  attempts_total: number;
  tests_published: number;
  tests_draft: number;
  tests_review: number;
}

export interface AuditEntry {
  id: string;
  actor_id: string;
  actor_name: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  created_at: string;
}

export interface AdminReview {
  id: string;
  user_name: string | null;
  user_email: string | null;
  exam_label: string | null;
  rating: number;
  text: string;
  is_published: boolean;
  created_at: string;
}

export interface AdminQuestionRow {
  id: string;
  module_id: string;
  order: number;
  type: string;
  prompt: string;
  domain: string | null;
  difficulty: number | null;
  correct_rate: number | null;
  median_time_ms: number | null;
  attempts_count: number;
  test_id: string | null;
  test_name: string | null;
}

/** Mirrors PlatformStatsOut — public landing-page numbers counted server-side. */
export interface PlatformStats {
  active_students: number;
  tests: number;
  questions: number;
  completed_attempts: number;
  courses: number;
  lessons: number;
  satisfaction_percent: number | null;
}

/** Mirrors ExamPartOut — one line of an exam's published format. */
export interface ExamPart {
  id: string;
  slug: string;
  kind: "full" | "section";
  title: string;
  summary: string | null;
  duration_minutes: number | null;
  detail: string | null;
  icon: string;
  order: number;
}

/** Mirrors CategoryDetailOut — a direction's own page. */
export interface CategoryDetail extends Omit<Category, "children" | "exam_count" | "course_count"> {
  parent_slug: string | null;
  parent_name: string | null;
  children: Category[];
  languages: Language[];
  parts: ExamPart[];
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  duration_seconds: number | null;
  is_me: boolean;
}

export interface LeaderboardOut {
  category_slug: string | null;
  category_name: string | null;
  participants: number;
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
}
