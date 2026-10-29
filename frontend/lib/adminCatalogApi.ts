import { adminFetch } from "@/lib/adminApi";
import type { Plan } from "@/features/premium/plans";
import type {
  AdminResult,
  AdminTest,
  AdminUser,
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

export const adminUsers = {
  list: (params: { q?: string; role?: string } = {}) => {
    const search = new URLSearchParams();
    if (params.q) search.set("q", params.q);
    if (params.role) search.set("role", params.role);
    const qs = search.toString();
    return adminFetch<AdminUser[]>(`/admin/users${qs ? `?${qs}` : ""}`);
  },
  setRole: (id: string, role: string) =>
    adminFetch<AdminUser>(`/admin/users/${id}/role`, json("PATCH", { role })),
};

export const adminResults = {
  list: (params: { test_id?: string; status?: string } = {}) => {
    const search = new URLSearchParams();
    if (params.test_id) search.set("test_id", params.test_id);
    if (params.status) search.set("status", params.status);
    const qs = search.toString();
    return adminFetch<AdminResult[]>(`/admin/results${qs ? `?${qs}` : ""}`);
  },
};

export const adminTests = {
  list: () => adminFetch<AdminTest[]>("/admin/tests"),
  update: (id: string, body: Body) => adminFetch<AdminTest>(`/admin/tests/${id}`, json("PATCH", body)),
};

export const adminPlans = {
  list: () => adminFetch<Plan[]>("/admin/plans"),
  create: (body: Body) => adminFetch<Plan>("/admin/plans", json("POST", body)),
  update: (id: string, body: Body) => adminFetch<Plan>(`/admin/plans/${id}`, json("PATCH", body)),
  remove: (id: string) => adminFetch<void>(`/admin/plans/${id}`, json("DELETE")),
};
