"use client";

import { FormEvent, useState } from "react";
import { ChevronDown, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { useConfirm, useToast } from "@/components/admin/AdminProviders";
import { AdminPage, Field, inputClass, textareaClass } from "@/components/admin/AdminPage";
import { Skeleton } from "@/components/ui/Skeleton";
import { AdminApiError } from "@/lib/adminApi";
import { adminCategories, adminCourses, adminLanguages } from "@/lib/adminCatalogApi";
import { useAsync } from "@/lib/hooks/useAsync";
import type { CourseCard } from "@/types/catalog";

const PRICE_LABEL: Record<string, string> = { free: "Bepul", paid: "Pullik" };

const EMPTY = {
  slug: "",
  title: "",
  description: "",
  cover_image_url: "",
  level: "beginner",
  category_id: "",
  language_id: "",
  price_type: "free",
};

export default function AdminCoursesPage() {
  const list = useAsync(() => adminCourses.list(), []);
  const categories = useAsync(() => adminCategories.list(), []);
  const languages = useAsync(() => adminLanguages.list(), []);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const toast = useToast();

  function fail(e: unknown, fallback: string) {
    toast.error(e instanceof AdminApiError ? e.message : fallback);
    setError(e instanceof AdminApiError ? e.message : fallback);
  }

  function startEdit(course: CourseCard) {
    setEditingId(course.id);
    setForm({
      slug: course.slug,
      title: course.title,
      description: course.description ?? "",
      cover_image_url: course.cover_image_url ?? "",
      level: course.level,
      category_id: course.category_id ?? "",
      language_id: course.language_id ?? "",
      price_type: course.price_type,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(EMPTY);
  }

  /** Creates a course, or saves the changes when one is being edited. */
  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = {
      ...form,
      description: form.description || null,
      cover_image_url: form.cover_image_url || null,
      category_id: form.category_id || null,
      language_id: form.language_id || null,
    };
    try {
      if (editingId) {
        await adminCourses.update(editingId, body);
        toast.success("Kurs saqlandi.");
      } else {
        await adminCourses.create({ ...body, order: (list.data ?? []).length * 10 });
        toast.success("Kurs yaratildi.");
      }
      cancelEdit();
      list.reload();
    } catch (e) {
      fail(e, editingId ? "Kursni saqlab bo'lmadi" : "Kurs yaratilmadi");
    } finally {
      setBusy(false);
    }
  }

  async function patch(course: CourseCard, body: Record<string, unknown>) {
    setError(null);
    try {
      await adminCourses.update(course.id, body);
      toast.success("Saqlandi.");
      list.reload();
    } catch (e) {
      fail(e, "Saqlab bo'lmadi");
    }
  }

  return (
    <AdminPage
      icon="GraduationCap"
      title="Kurslar"
      description="Kurs, modul va darslarni boshqaring. Nashr qilingan kurs o'quvchi kabinetida ko'rinadi."
      error={error}
    >
      <form onSubmit={create} className="card mb-6 grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-4">
        <Field label="Slug">
          <input
            required
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
            className={inputClass}
            placeholder="ielts-writing"
          />
        </Field>
        <Field label="Sarlavha">
          <input
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className={inputClass}
            placeholder="IELTS Writing Task 2"
          />
        </Field>
        <Field label="Kategoriya">
          <select
            value={form.category_id}
            onChange={(e) => setForm({ ...form, category_id: e.target.value })}
            className={inputClass}
          >
            <option value="">— yo&apos;q —</option>
            {(categories.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Til">
          <select
            value={form.language_id}
            onChange={(e) => setForm({ ...form, language_id: e.target.value })}
            className={inputClass}
          >
            <option value="">— yo&apos;q —</option>
            {(languages.data ?? []).map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Daraja">
          <select
            value={form.level}
            onChange={(e) => setForm({ ...form, level: e.target.value })}
            className={inputClass}
          >
            <option value="beginner">Boshlang&apos;ich</option>
            <option value="intermediate">O&apos;rta</option>
            <option value="advanced">Yuqori</option>
          </select>
        </Field>
        <Field label="Narx turi">
          <select
            value={form.price_type}
            onChange={(e) => setForm({ ...form, price_type: e.target.value })}
            className={inputClass}
          >
            <option value="free">Bepul</option>
            <option value="paid">Pullik</option>
          </select>
        </Field>
        <Field label="Muqova rasmi URL">
          <input
            value={form.cover_image_url}
            onChange={(e) => setForm({ ...form, cover_image_url: e.target.value })}
            className={inputClass}
            placeholder="/images/..."
          />
        </Field>
        <div className="md:col-span-2 xl:col-span-3">
          <Field label="Tavsif">
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className={textareaClass}
            />
          </Field>
        </div>
        <div className="flex items-end">
          <div className="flex w-full gap-2">
            <button type="submit" disabled={busy} className="btn-primary focusable flex-1">
              {busy ? "Saqlanmoqda..." : editingId ? "Saqlash" : "Kurs yaratish"}
            </button>
            {editingId && (
              <button type="button" onClick={cancelEdit} className="btn-ghost focusable">
                Bekor qilish
              </button>
            )}
          </div>
        </div>
      </form>

      {list.loading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : (
        <div className="flex flex-col gap-3">
          {(list.data ?? []).map((course) => (
            <section key={course.id} className="card overflow-hidden">
              <div className="flex flex-wrap items-center gap-3 p-4">
                <button
                  type="button"
                  onClick={() => setExpanded(expanded === course.id ? null : course.id)}
                  aria-expanded={expanded === course.id}
                  className="focusable rounded-lg p-1.5 text-muted hover:bg-card-hover hover:text-ink"
                  aria-label="Modullarni ko'rsatish"
                >
                  {expanded === course.id ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">{course.title}</p>
                  <p className="truncate text-xs text-muted">
                    /{course.slug} · {course.lesson_count} dars
                    {course.category_name ? ` · ${course.category_name}` : ""}
                  </p>
                </div>
                <select
                  value={course.price_type}
                  onChange={(e) => patch(course, { price_type: e.target.value })}
                  aria-label={`${course.title} narx turi`}
                  className={`${inputClass} h-10 w-auto font-semibold ${
                    course.price_type === "paid" ? "text-[#C2820B]" : "text-[#0E9F6E]"
                  }`}
                >
                  {Object.entries(PRICE_LABEL).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => startEdit(course)}
                  className="focusable rounded-lg p-2 text-muted hover:bg-card-hover hover:text-primary"
                  aria-label={`${course.title} ni tahrirlash`}
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <label className="flex items-center gap-2 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={course.is_published}
                    onChange={(e) => patch(course, { is_published: e.target.checked })}
                    className="h-4 w-4 accent-[#EC4899]"
                  />
                  Nashr qilingan
                </label>
              </div>

              {expanded === course.id && <CourseModules courseId={course.id} onChange={list.reload} />}
            </section>
          ))}
          {(list.data ?? []).length === 0 && (
            <p className="card p-6 text-center text-sm text-muted">Kurs yo&apos;q.</p>
          )}
        </div>
      )}
    </AdminPage>
  );
}

function CourseModules({ courseId, onChange }: { courseId: string; onChange: () => void }) {
  const confirm = useConfirm();
  const modules = useAsync(() => adminCourses.modules(courseId), [courseId]);
  const [moduleTitle, setModuleTitle] = useState("");
  const [lessonDraft, setLessonDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  function fail(e: unknown, fallback: string) {
    setError(e instanceof AdminApiError ? e.message : fallback);
  }

  function refresh() {
    modules.reload();
    onChange();
  }

  return (
    <div className="border-t border-line bg-bg/40 p-4">
      {error && (
        <p role="alert" className="mb-3 text-sm text-rose-300">
          {error}
        </p>
      )}

      <form
        className="mb-4 flex flex-wrap gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!moduleTitle.trim()) return;
          try {
            await adminCourses.createModule(courseId, {
              title: moduleTitle.trim(),
              order: (modules.data ?? []).length * 10,
            });
            setModuleTitle("");
            refresh();
          } catch (e) {
            fail(e, "Modul qo'shilmadi");
          }
        }}
      >
        <input
          value={moduleTitle}
          onChange={(e) => setModuleTitle(e.target.value)}
          placeholder="Yangi modul nomi"
          aria-label="Yangi modul nomi"
          className={`${inputClass} min-w-[220px] flex-1`}
        />
        <button type="submit" className="btn-ghost focusable">
          <Plus className="h-4 w-4" /> Modul
        </button>
      </form>

      {modules.loading ? (
        <Skeleton className="h-24 w-full rounded-xl" />
      ) : (
        <ul className="flex flex-col gap-3">
          {(modules.data ?? []).map((module) => (
            <li key={module.id} className="rounded-xl border border-line bg-card p-3">
              <div className="flex items-center gap-2">
                <p className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                  {module.title}
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await confirm({
                      title: `"${module.title}" modulini o'chiramizmi?`,
                      message: "Ichidagi barcha darslar ham o'chadi.",
                      confirmLabel: "O'chirish",
                      danger: true,
                    });
                    if (!ok) return;
                    try {
                      await adminCourses.removeModule(module.id);
                      refresh();
                    } catch (e) {
                      fail(e, "O'chirib bo'lmadi");
                    }
                  }}
                  className="focusable rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/10"
                  aria-label={`${module.title} modulini o'chirish`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <ul className="mt-2 flex flex-col gap-1">
                {module.lessons.map((lesson) => (
                  <li key={lesson.id} className="flex items-center gap-2 text-sm text-muted">
                    <span className="min-w-0 flex-1 truncate">{lesson.title}</span>
                    {lesson.is_free && <span className="chip shrink-0 text-primary">Bepul</span>}
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await adminCourses.removeLesson(lesson.id);
                          refresh();
                        } catch (e) {
                          fail(e, "O'chirib bo'lmadi");
                        }
                      }}
                      className="focusable rounded-lg p-1 text-rose-300 hover:bg-rose-500/10"
                      aria-label={`${lesson.title} darsini o'chirish`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>

              <form
                className="mt-2 flex flex-wrap gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const title = (lessonDraft[module.id] ?? "").trim();
                  if (!title) return;
                  try {
                    await adminCourses.createLesson(module.id, {
                      title,
                      order: module.lessons.length * 10,
                    });
                    setLessonDraft({ ...lessonDraft, [module.id]: "" });
                    refresh();
                  } catch (e) {
                    fail(e, "Dars qo'shilmadi");
                  }
                }}
              >
                <input
                  value={lessonDraft[module.id] ?? ""}
                  onChange={(e) => setLessonDraft({ ...lessonDraft, [module.id]: e.target.value })}
                  placeholder="Yangi dars nomi"
                  aria-label={`${module.title} uchun yangi dars`}
                  className={`${inputClass} h-9 min-w-[200px] flex-1`}
                />
                <button type="submit" className="btn-ghost focusable h-9">
                  <Plus className="h-3.5 w-3.5" /> Dars
                </button>
              </form>
            </li>
          ))}
          {(modules.data ?? []).length === 0 && (
            <li className="text-sm text-muted">Modul yo&apos;q.</li>
          )}
        </ul>
      )}
    </div>
  );
}
