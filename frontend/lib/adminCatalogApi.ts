import { adminFetch } from "@/lib/adminApi";
import type { Plan } from "@/features/premium/plans";
import type {
  AdminDashboard,
  AdminQuestionRow,
  AdminResult,
  AdminReview,
  AdminTest,
  AdminTestRow,
  AdminUser,
  AuditEntry,
  Category,
  CourseCard,
  CourseModule,
  Language,
  Lesson,
} from "@/types/catalog";

type Body = Record<string, unknown>;

const json = (method: string, body?: Body): RequestInit => ({
  method,
  ...(body ? { body: JSON.stringify(body) } : {}),
});

export const adminCategories = {
  list: () => adminFetch<Category[]>("/admin/categories"),
  create: (body: Body) => adminFetch<Category>("/admin/categories", json("POST", body)),
  update: (id: string, body: Body) =>
    adminFetch<Category>(`/admin/categories/${id}`, json("PATCH", body)),
  remove: (id: string) => adminFetch<void>(`/admin/categories/${id}`, json("DELETE")),
  reorder: (ids: string[]) =>
    adminFetch<void>("/admin/categories/order", { method: "PUT", body: JSON.stringify(ids) }),
};

export const adminLanguages = {
  list: () => adminFetch<Language[]>("/admin/languages"),
  create: (body: Body) => adminFetch<Language>("/admin/languages", json("POST", body)),
  update: (id: string, body: Body) =>
    adminFetch<Language>(`/admin/languages/${id}`, json("PATCH", body)),
  remove: (id: string) => adminFetch<void>(`/admin/languages/${id}`, json("DELETE")),
};

export const adminCourses = {
  list: () => adminFetch<CourseCard[]>("/admin/courses"),
  create: (body: Body) => adminFetch<CourseCard>("/admin/courses", json("POST", body)),
  update: (id: string, body: Body) =>
    adminFetch<CourseCard>(`/admin/courses/${id}`, json("PATCH", body)),
  modules: (courseId: string) =>
    adminFetch<CourseModule[]>(`/admin/courses/${courseId}/modules`),
  createModule: (courseId: string, body: Body) =>
    adminFetch<CourseModule>(`/admin/courses/${courseId}/modules`, json("POST", body)),
  updateModule: (moduleId: string, body: Body) =>
    adminFetch<CourseModule>(`/admin/course-modules/${moduleId}`, json("PATCH", body)),
  removeModule: (moduleId: string) =>
    adminFetch<void>(`/admin/course-modules/${moduleId}`, json("DELETE")),
  createLesson: (moduleId: string, body: Body) =>
    adminFetch<Lesson>(`/admin/course-modules/${moduleId}/lessons`, json("POST", body)),
  updateLesson: (lessonId: string, body: Body) =>
    adminFetch<Lesson>(`/admin/lessons/${lessonId}`, json("PATCH", body)),
  removeLesson: (lessonId: string) =>
    adminFetch<void>(`/admin/lessons/${lessonId}`, json("DELETE")),
};

function qs(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

/** How many rows one request returns; the API caps it at 200. */
export const PAGE_SIZE = 50;

export const adminUsers = {
  list: (params: { q?: string; role?: string; offset?: number } = {}) =>
    adminFetch<AdminUser[]>(`/admin/users${qs({ ...params, limit: PAGE_SIZE })}`),
  setRole: (id: string, role: string) =>
    adminFetch<AdminUser>(`/admin/users/${id}/role`, json("PATCH", { role })),
};

export const adminResults = {
  list: (params: { test_id?: string; status?: string; offset?: number } = {}) =>
    adminFetch<AdminResult[]>(`/admin/results${qs({ ...params, limit: PAGE_SIZE })}`),
};

export const adminTests = {
  list: () => adminFetch<AdminTestRow[]>("/admin/tests"),
  update: (id: string, body: Body) => adminFetch<AdminTest>(`/admin/tests/${id}`, json("PATCH", body)),
};

export const adminQuestions = {
  list: (params: { q?: string; section?: string; offset?: number } = {}) =>
    adminFetch<AdminQuestionRow[]>(`/admin/questions${qs({ ...params, limit: PAGE_SIZE })}`),
};

export const adminDashboard = {
  get: () => adminFetch<AdminDashboard>("/admin/dashboard"),
};

export const adminAudit = {
  list: (params: { offset?: number; limit?: number } = {}) =>
    adminFetch<AuditEntry[]>(`/admin/audit-log${qs({ limit: PAGE_SIZE, ...params })}`),
};

export const adminReviews = {
  list: (params: { offset?: number } = {}) =>
    adminFetch<AdminReview[]>(`/admin/reviews${qs({ ...params, limit: PAGE_SIZE })}`),
  setPublished: (id: string, isPublished: boolean) =>
    adminFetch<unknown>(`/reviews/${id}/moderation`, json("PATCH", { is_published: isPublished })),
};

export const adminPlans = {
  list: () => adminFetch<Plan[]>("/admin/plans"),
  create: (body: Body) => adminFetch<Plan>("/admin/plans", json("POST", body)),
  update: (id: string, body: Body) => adminFetch<Plan>(`/admin/plans/${id}`, json("PATCH", body)),
  remove: (id: string) => adminFetch<void>(`/admin/plans/${id}`, json("DELETE")),
};
