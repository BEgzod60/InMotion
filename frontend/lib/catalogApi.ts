import { api } from "@/lib/studentApi";
import type {
  Category,
  CategoryDetail,
  ContinueOut,
  CourseCard,
  CourseDetail,
  DashboardStats,
  ExamCard,
  Language,
  LeaderboardOut,
  NavigationOut,
  PlatformStats,
} from "@/types/catalog";

/**
 * Catalog reads are public; `api` attaches the student token when there is
 * one so the same calls also return per-user course progress.
 */
export interface DemoTest {
  id: string;
  name: string;
  description: string | null;
  question_count: number;
  minutes: number;
}

export const catalogApi = {
  /** The free demo test every account can open; 404 when none is seeded. */
  demoTest: () => api<DemoTest>("/catalog/demo-test"),
  navigation: () => api<NavigationOut>("/catalog/navigation"),
  categories: () => api<Category[]>("/catalog/categories"),
  category: (slug: string) => api<CategoryDetail>(`/catalog/categories/${slug}`),
  stats: () => api<PlatformStats>("/catalog/stats"),
  leaderboard: (category?: string, limit = 20) =>
    api<LeaderboardOut>(`/catalog/leaderboard${query({ category, limit })}`),
  languages: () => api<Language[]>("/catalog/languages"),
  exams: (
    params: { category?: string; language?: string; limit?: number; sort?: "new" | "popular" } = {}
  ) =>
    api<ExamCard[]>(`/catalog/exams${query(params)}`),
  courses: (params: { category?: string; limit?: number } = {}) =>
    api<CourseCard[]>(`/catalog/courses${query(params)}`),
  course: (slug: string) => api<CourseDetail>(`/catalog/courses/${slug}`),
};

export const meApi = {
  stats: () => api<DashboardStats>("/me/stats"),
  continueLearning: () => api<ContinueOut>("/me/continue"),
  courses: () => api<CourseCard[]>("/me/courses"),
  enroll: (courseId: string) =>
    api<{ enrolled: boolean }>(`/me/courses/${courseId}/enroll`, { method: "POST" }),
  setLessonProgress: (courseId: string, lessonId: string, completed: boolean) =>
    api<{ completed_lesson_ids: string[]; progress_percent: number }>(
      `/me/courses/${courseId}/progress`,
      { method: "PUT", body: JSON.stringify({ lesson_id: lessonId, completed }) }
    ),
};

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}
