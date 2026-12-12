/** Types and calls for InMotion Education. Mirrors backend/app/schemas/education.py. */
import { api, apiUpload } from "@/lib/studentApi";

export type CenterRole = "owner" | "admin" | "teacher" | "group_manager" | "student";
export type StaffRole = Exclude<CenterRole, "student">;

/** Sees and manages the whole center (owner and center admin). */
export const isManager = (role: CenterRole) => role === "owner" || role === "admin";
/** May create tests and live exams. */
export const canCreateContent = (role: CenterRole) => role === "owner" || role === "admin" || role === "teacher";

export interface Center {
  id: string;
  name: string;
  description: string;
  logo_url: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  address: string | null;
  status: string;
  created_at: string;
}
export interface MyCenter extends Center {
  my_role: CenterRole;
}
export interface Application {
  id: string;
  name: string;
  description: string;
  logo_url: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  address: string | null;
  status: "pending" | "approved" | "rejected";
  review_note: string | null;
  center_id: string | null;
  created_at: string;
}
export interface AdminApplication extends Application {
  applicant_id: string;
  applicant_name: string | null;
  applicant_email: string | null;
}
export interface AdminCenter extends Center {
  max_students: number | null;
  member_count: number;
  plan_slug: string | null;
  subscription_status: string | null;
}
export interface Page<T> {
  total: number;
  limit: number;
  offset: number;
  items: T[];
}
export interface PlanInfo {
  id: string;
  slug: string;
  name: string;
  max_students: number | null;
  max_staff: number | null;
  features: string[];
  price_monthly_uzs: number | null;
  is_active: boolean;
}
export interface Billing {
  status: "legacy" | "trial" | "active" | "past_due" | "expired";
  writable: boolean;
  plan_slug: string | null;
  plan_name: string | null;
  current_period_end: string | null;
  grace_until: string | null;
  max_students: number | null;
  max_staff: number | null;
  students: number;
  staff: number;
  features: string[];
  over_limit: boolean;
}
export interface Subscription {
  plan_slug: string;
  plan_name: string;
  status: string;
  effective_status: string;
  current_period_end: string | null;
  grace_until: string | null;
}

export type LinkStatus = "pending" | "verification_required" | "active" | "revoked" | "rejected";
export type Relationship = "father" | "mother" | "guardian" | "other";
export interface Child {
  link_id: string;
  student_id: string;
  name: string | null;
  avatar_url: string | null;
  relationship: Relationship;
  status: LinkStatus;
  method: string;
  centers: string[];
  tests_completed: number | null;
  average_percentage: number | null;
  next_exam: string | null;
}
export interface ChildResult {
  test_title: string;
  subject: string | null;
  center_name: string;
  submitted_at: string | null;
  released: boolean;
  percentage: number | null;
  passed: boolean | null;
}
export interface ChildDetail {
  student_id: string;
  name: string | null;
  avatar_url: string | null;
  relationship: Relationship;
  centers: { id: string; name: string; logo_url: string | null }[];
  tests_completed: number;
  average_percentage: number | null;
  results: ChildResult[];
  upcoming: { title: string; center_name: string; start_at: string; end_at: string; duration_minutes: number }[];
  trend: { date: string; average: number; attempts: number }[];
}
export interface ParentPrefs {
  telegram_linked: boolean;
  telegram_enabled: boolean;
  telegram_problem: boolean;
  include_scores: boolean;
  notify_exams: boolean;
  notify_results: boolean;
  notify_announcements: boolean;
  weekly_report: "off" | "weekly" | "monthly";
}
export interface ChildReport {
  student_id: string;
  name: string | null;
  avatar_url: string | null;
  centers: string[];
  days: number;
  tests_completed: number;
  hidden_results: number;
  average_percentage: number | null;
  previous_average: number | null;
  change: number | null;
  active_days: number;
  by_subject: { subject: string; average: number; tests: number }[];
  needs_attention: string[];
  upcoming_exams: number;
}
export interface DeliveryReport {
  counts: Record<string, number>;
  problems: { id: string; event: string; guardian_email_masked: string; status: string; attempts: number; last_error: string | null; created_at: string }[];
}
export interface StudentGuardian {
  link_id: string;
  guardian_name: string | null;
  guardian_email_masked: string;
  guardian_avatar_url: string | null;
  relationship: Relationship;
  status: LinkStatus;
  method: string;
  center_name: string | null;
  created_at: string;
}
export interface CenterGuardianLink {
  link_id: string;
  student_id: string;
  student_name: string | null;
  guardian_name: string | null;
  guardian_email_masked: string;
  relationship: Relationship;
  status: LinkStatus;
  created_at: string;
}

export interface Member {
  user_id: string;
  name: string | null;
  email_masked: string;
  avatar_url: string | null;
  role: CenterRole;
  joined_at: string;
  groups: string[];
}
export interface Group {
  id: string;
  name: string;
  description: string;
  subject: string | null;
  teacher_id: string | null;
  teacher_name: string | null;
  status: string;
  student_count: number;
  created_at: string;
}
export interface UserHit {
  user_id: string;
  name: string | null;
  email_masked: string;
  avatar_url: string | null;
}
export interface Invitation {
  id: string;
  center_id: string;
  center_name: string;
  center_logo_url: string | null;
  kind: "user" | "link";
  role: "student" | "teacher" | "group_manager" | "admin";
  group_id: string | null;
  group_name: string | null;
  invited_user_id: string | null;
  invited_user_name: string | null;
  status: "pending" | "accepted" | "rejected" | "cancelled" | "expired";
  expires_at: string;
  created_at: string;
  tests: { title: string; questions: number; minutes: number }[];
}
export interface Dashboard {
  total_students: number;
  active_groups: number;
  total_tests: number;
  completed_exams: number;
  average_percentage: number | null;
  non_participants: number;
}
export interface QuestionDraft {
  type: "mcq" | "spr";
  prompt: string;
  options: Record<string, string>;
  answer: string;
  explanation_uz?: string | null;
}
export interface TestConfig {
  title: string;
  description: string;
  subject: string | null;
  difficulty: "easy" | "medium" | "hard";
  duration_minutes: number;
  passing_score: number;
  max_attempts: number;
  start_at: string | null;
  end_at: string | null;
  shuffle_questions: boolean;
  shuffle_answers: boolean;
  show_results: boolean;
  review_answers: boolean;
}
export interface CenterTest extends TestConfig {
  id: string;
  status: "draft" | "published" | "archived";
  question_count: number;
  created_by: string;
  created_at: string;
}
export interface Assignment {
  id: string;
  target_type: "user" | "group" | "center";
  target_id: string;
  target_name: string | null;
  created_at: string;
}
export interface MyTest {
  id: string;
  title: string;
  description: string;
  subject: string | null;
  duration_minutes: number;
  question_count: number;
  max_attempts: number;
  attempts_used: number;
  start_at: string | null;
  end_at: string | null;
  availability: "upcoming" | "open" | "closed";
  in_progress_attempt_id: string | null;
  last_percentage: number | null;
  last_attempt_id: string | null;
}
export interface RunQuestion {
  id: string;
  type: "mcq" | "spr";
  prompt: string;
  passage: string | null;
  options: { key: string; text: string }[];
}
export interface Run {
  id: string;
  center_id: string;
  center_test_id: string;
  test_title: string;
  status: string;
  started_at: string;
  deadline: string;
  server_now: string;
  questions: RunQuestion[];
  answers: Record<string, string>;
}
export interface AttemptResult {
  attempt_id: string;
  test_title: string;
  status: string;
  show_results: boolean;
  correct_count: number | null;
  total_questions: number | null;
  percentage: number | null;
  passed: boolean | null;
  duration_seconds: number | null;
  submitted_at: string | null;
  questions:
    | {
        id: string;
        prompt: string;
        options: Record<string, string>;
        student_answer: string | null;
        correct_answer: string;
        correct: boolean;
        explanation_uz: string | null;
      }[]
    | null;
}
export interface ResultRow {
  attempt_id: string;
  user_id: string;
  student_name: string | null;
  groups: string[];
  test_id: string;
  test_title: string;
  subject: string | null;
  correct: number;
  incorrect: number;
  total: number;
  percentage: number;
  passed: boolean;
  duration_seconds: number | null;
  submitted_at: string;
}
export interface ResultPage extends Page<ResultRow> {
  summary: {
    attempts: number;
    average_percentage: number | null;
    highest: number | null;
    lowest: number | null;
    pass_rate: number | null;
  };
}
export interface Notice {
  id: string;
  type: string;
  title: string;
  message: string;
  related_type: string | null;
  related_id: string | null;
  action_url: string | null;
  /** Values for rendering `type` in the reader's language; null on old rows. */
  params: Record<string, string | number | boolean | null> | null;
  read: boolean;
  created_at: string;
}
export interface NoticePage extends Page<Notice> {
  unread_count: number;
}

export interface Exam {
  id: string;
  center_test_id: string;
  test_title: string;
  title: string;
  start_at: string;
  end_at: string;
  status: string;
  phase: "upcoming" | "live" | "ended" | "cancelled";
  group_ids: string[] | null;
  participant_count: number;
  duration_minutes: number;
  question_count: number;
}
export interface ExamParticipant {
  user_id: string;
  name: string | null;
  groups: string[];
  state: "not_started" | "in_progress" | "finished";
  started_at: string | null;
  submitted_at: string | null;
  percentage: number | null;
  correct: number | null;
  total: number | null;
}
export interface ExamBoard extends Exam {
  not_started: number;
  in_progress: number;
  finished: number;
  average_percentage: number | null;
  participants: ExamParticipant[];
  server_now: string;
}
export interface MyExam {
  id: string;
  title: string;
  start_at: string;
  end_at: string;
  phase: Exam["phase"];
  duration_minutes: number;
  question_count: number;
  attempt_id: string | null;
  attempt_status: string | null;
  percentage: number | null;
}
export interface Announcement {
  id: string;
  title: string;
  body: string;
  author_name: string | null;
  group_ids: string[] | null;
  group_names: string[];
  created_at: string;
}
export interface Drafts {
  questions: QuestionDraft[];
  flagged: { index: number; reasons: string[] }[];
  filename: string;
}
export interface BankQuestion extends QuestionDraft {
  id: string;
  passage: string | null;
  domain: string | null;
}
export interface Analytics {
  group_averages: { group: string; average: number; attempts: number }[];
  test_averages: { test: string; average: number; attempts: number; pass_rate: number }[];
  subject_performance: { subject: string; average: number; attempts: number }[];
  trend: { date: string; attempts: number; average: number }[];
  distribution: { label: string; count: number }[];
  hardest_questions: { test: string; prompt: string; correct_rate: number; answered: number }[];
  completion_rate: number | null;
  center_average: number | null;
}

const json = (body: unknown) => JSON.stringify(body);
const qs = (params: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};
const base = (c: string) => `/education/centers/${c}`;

export const eduApi = {
  centers: () => api<MyCenter[]>("/education/centers"),
  center: (id: string) => api<MyCenter>(base(id)),
  updateCenter: (id: string, body: Partial<Center>) => api<Center>(base(id), { method: "PATCH", body: json(body) }),
  uploadLogo: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return apiUpload<{ url: string }>("/education/uploads/logo", fd);
  },
  apply: (body: Partial<Application>) => api<Application>("/education/applications", { method: "POST", body: json(body) }),
  myApplications: () => api<Application[]>("/education/applications/me"),
  dashboard: (c: string) => api<Dashboard>(`${base(c)}/dashboard`),
  members: (c: string, p: { role?: string; q?: string; limit?: number; offset?: number }) =>
    api<Page<Member>>(`${base(c)}/members${qs(p)}`),
  removeMember: (c: string, uid: string) => api<void>(`${base(c)}/members/${uid}`, { method: "DELETE" }),
  groups: (c: string) => api<Group[]>(`${base(c)}/groups`),
  createGroup: (c: string, body: Partial<Group>) => api<Group>(`${base(c)}/groups`, { method: "POST", body: json(body) }),
  updateGroup: (c: string, g: string, body: Partial<Group>) =>
    api<Group>(`${base(c)}/groups/${g}`, { method: "PATCH", body: json(body) }),
  groupStudents: (c: string, g: string) => api<Member[]>(`${base(c)}/groups/${g}/students`),
  addToGroup: (c: string, g: string, user_ids: string[]) =>
    api<{ added: number }>(`${base(c)}/groups/${g}/students`, { method: "POST", body: json({ user_ids }) }),
  removeFromGroup: (c: string, g: string, uid: string) =>
    api<void>(`${base(c)}/groups/${g}/students/${uid}`, { method: "DELETE" }),
  moveStudent: (c: string, g: string, uid: string, to_group_id: string) =>
    api<unknown>(`${base(c)}/groups/${g}/students/${uid}/move`, { method: "POST", body: json({ to_group_id }) }),
  searchUsers: (c: string, q: string) => api<UserHit[]>(`${base(c)}/users/search${qs({ q })}`),
  invite: (c: string, body: { user_ids: string[]; role: string; group_id?: string | null }) =>
    api<{ created: number; skipped: number }>(`${base(c)}/invitations`, { method: "POST", body: json(body) }),
  inviteLink: (c: string, body: { role: string; group_id?: string | null; expires_in_days: number }) =>
    api<{ id: string; token: string; expires_at: string }>(`${base(c)}/invitations/link`, { method: "POST", body: json(body) }),
  centerInvitations: (c: string, p: { status?: string; limit?: number; offset?: number }) =>
    api<Page<Invitation>>(`${base(c)}/invitations${qs(p)}`),
  cancelInvitation: (c: string, id: string) => api<unknown>(`${base(c)}/invitations/${id}/cancel`, { method: "POST" }),
  myInvitations: () => api<Invitation[]>("/education/invitations/me"),
  acceptInvitation: (id: string) => api<{ center_id: string }>(`/education/invitations/${id}/accept`, { method: "POST" }),
  rejectInvitation: (id: string) => api<unknown>(`/education/invitations/${id}/reject`, { method: "POST" }),
  linkPreview: (token: string) =>
    api<{ center_name: string; center_logo_url: string | null; group_name: string | null; role: string; expires_at: string }>(
      `/education/invitations/link/${encodeURIComponent(token)}`,
    ),
  acceptLink: (token: string) =>
    api<{ center_id: string }>(`/education/invitations/link/${encodeURIComponent(token)}/accept`, { method: "POST" }),
  tests: (c: string, p: { status?: string; q?: string; limit?: number; offset?: number }) =>
    api<Page<CenterTest>>(`${base(c)}/tests${qs(p)}`),
  test: (c: string, id: string) => api<CenterTest & { questions: (QuestionDraft & { id: string })[] }>(`${base(c)}/tests/${id}`),
  createTest: (c: string, body: TestConfig & { questions: QuestionDraft[] }) =>
    api<CenterTest>(`${base(c)}/tests`, { method: "POST", body: json(body) }),
  updateTest: (c: string, id: string, body: Partial<TestConfig> & { questions?: QuestionDraft[] }) =>
    api<CenterTest>(`${base(c)}/tests/${id}`, { method: "PATCH", body: json(body) }),
  publishTest: (c: string, id: string) => api<CenterTest>(`${base(c)}/tests/${id}/publish`, { method: "POST" }),
  archiveTest: (c: string, id: string) => api<CenterTest>(`${base(c)}/tests/${id}/archive`, { method: "POST" }),
  assign: (c: string, id: string, target_type: string, target_ids: string[]) =>
    api<{ created: number; notified: number }>(`${base(c)}/tests/${id}/assignments`, {
      method: "POST",
      body: json({ target_type, target_ids }),
    }),
  assignments: (c: string, id: string) => api<Assignment[]>(`${base(c)}/tests/${id}/assignments`),
  unassign: (c: string, id: string, aid: string) =>
    api<void>(`${base(c)}/tests/${id}/assignments/${aid}`, { method: "DELETE" }),
  results: (c: string, p: Record<string, string | number | undefined>) => api<ResultPage>(`${base(c)}/results${qs(p)}`),
  myTests: (c: string) => api<MyTest[]>(`${base(c)}/my-tests`),
  start: (testId: string) => api<Run>(`/education/tests/${testId}/start`, { method: "POST" }),
  attempt: (id: string) => api<Run>(`/education/attempts/${id}`),
  saveAnswers: (id: string, answers: Record<string, string>) =>
    api<{ saved: number }>(`/education/attempts/${id}/answers`, { method: "PUT", body: json({ answers }) }),
  submit: (id: string, answers?: Record<string, string>) =>
    api<AttemptResult>(`/education/attempts/${id}/submit`, { method: "POST", body: json({ answers: answers ?? null }) }),
  result: (id: string) => api<AttemptResult>(`/education/attempts/${id}/result`),
  // notifications
  notices: (p: { unread_only?: boolean; limit?: number; offset?: number }) =>
    api<NoticePage>(`/notifications${qs({ ...p, unread_only: p.unread_only ? "true" : undefined })}`),
  unreadCount: () => api<{ unread_count: number }>("/notifications/unread-count"),
  markRead: (id: string) => api<Notice>(`/notifications/${id}/read`, { method: "POST" }),
  markAllRead: () => api<unknown>("/notifications/read-all", { method: "POST" }),
  // exams
  exams: (c: string) => api<Exam[]>(`${base(c)}/exams`),
  createExam: (c: string, body: { center_test_id: string; title?: string; start_at: string; end_at: string; group_ids: string[] | null }) =>
    api<Exam>(`${base(c)}/exams`, { method: "POST", body: json(body) }),
  examBoard: (c: string, id: string) => api<ExamBoard>(`${base(c)}/exams/${id}`),
  cancelExam: (c: string, id: string) => api<unknown>(`${base(c)}/exams/${id}/cancel`, { method: "POST" }),
  myExams: (c: string) => api<MyExam[]>(`${base(c)}/my-exams`),
  startExam: (id: string) => api<Run>(`/education/exams/${id}/start`, { method: "POST" }),
  // announcements
  announcements: (c: string) => api<Announcement[]>(`${base(c)}/announcements`),
  createAnnouncement: (c: string, body: { title: string; body: string; group_ids: string[] | null }) =>
    api<Announcement>(`${base(c)}/announcements`, { method: "POST", body: json(body) }),
  deleteAnnouncement: (c: string, id: string) => api<void>(`${base(c)}/announcements/${id}`, { method: "DELETE" }),
  // tools
  bulkInvite: (c: string, file: File, role: string, group_id: string | null) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("role", role);
    if (group_id) fd.append("group_id", group_id);
    return apiUpload<{ created: number; skipped: number; not_found: string[]; total_rows: number }>(`${base(c)}/invitations/bulk`, fd);
  },
  importTest: (c: string, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return apiUpload<Drafts>(`${base(c)}/tests/import`, fd);
  },
  generate: (c: string, body: { topic: string; count: number; difficulty: string }) =>
    api<Drafts>(`${base(c)}/tests/generate`, { method: "POST", body: json(body) }),
  bank: (c: string, p: { q?: string; limit?: number; offset?: number }) => api<Page<BankQuestion>>(`${base(c)}/question-bank${qs(p)}`),
  analytics: (c: string, days: number) => api<Analytics>(`${base(c)}/analytics${qs({ days })}`),
  exportUrl: (c: string, format: "xlsx" | "pdf", p: Record<string, string | undefined>) =>
    `/api/v1${base(c)}/results/export${qs({ format, ...p })}`,
  preferences: () => api<{ telegram_notifications: boolean; telegram_linked: boolean }>("/notifications/preferences"),
  setPreferences: (telegram_notifications: boolean) =>
    api<{ telegram_notifications: boolean; telegram_linked: boolean }>("/notifications/preferences", {
      method: "PUT",
      body: json({ telegram_notifications }),
    }),
  // super admin
  adminApplications: (status: string) => api<AdminApplication[]>(`/admin/education/applications${qs({ status })}`),
  adminApprove: (id: string) => api<AdminCenter>(`/admin/education/applications/${id}/approve`, { method: "POST" }),
  adminReject: (id: string, note: string) =>
    api<unknown>(`/admin/education/applications/${id}/reject`, { method: "POST", body: json({ note }) }),
  // parent portal
  children: () => api<Child[]>("/parent/children"),
  child: (studentId: string) => api<ChildDetail>(`/parent/children/${studentId}`),
  redeemCode: (code: string, relationship: Relationship) =>
    api<{ link_id: string; status: LinkStatus }>("/parent/links/redeem", { method: "POST", body: json({ code, relationship }) }),
  guardianRevoke: (linkId: string) => api<unknown>(`/parent/links/${linkId}/revoke`, { method: "POST" }),
  invitePreview: (token: string) =>
    api<{ center_name: string; student_first_name: string; expires_at: string }>(`/parent/invites/${encodeURIComponent(token)}`),
  inviteAccept: (token: string, relationship: Relationship) =>
    api<{ link_id: string; status: LinkStatus }>(`/parent/invites/${encodeURIComponent(token)}/accept`, { method: "POST", body: json({ relationship }) }),
  parentPrefs: () => api<ParentPrefs>("/parent/preferences"),
  setParentPrefs: (body: Partial<Omit<ParentPrefs, "telegram_linked" | "telegram_problem">>) =>
    api<ParentPrefs>("/parent/preferences", { method: "PUT", body: json(body) }),
  parentReports: (days: number) => api<ChildReport[]>(`/parent/reports?days=${days}`),
  telegramLinkToken: () => api<{ deep_link: string | null; token: string }>("/users/me/link-telegram/token", { method: "POST" }),
  adminParentDeliveries: () => api<DeliveryReport>("/admin/education/parent-deliveries"),
  // student
  myGuardians: () => api<StudentGuardian[]>("/me/guardians"),
  makeGuardianCode: () => api<{ code: string; expires_at: string }>("/me/guardians/code", { method: "POST" }),
  guardianAct: (linkId: string, act: "confirm" | "reject" | "revoke") => api<unknown>(`/me/guardians/${linkId}/${act}`, { method: "POST" }),
  // center
  centerGuardianInvite: (c: string, studentId: string) =>
    api<{ token: string; expires_at: string }>(`/education/centers/${c}/students/${studentId}/guardian-invites`, { method: "POST" }),
  centerGuardianLinks: (c: string) => api<CenterGuardianLink[]>(`/education/centers/${c}/guardian-links`),
  centerGuardianAct: (c: string, linkId: string, act: "confirm" | "reject" | "revoke") =>
    api<unknown>(`/education/centers/${c}/guardian-links/${linkId}/${act}`, { method: "POST" }),
  billing: (c: string) => api<Billing>(`/education/centers/${c}/billing`),
  adminPlans: () => api<PlanInfo[]>("/admin/education/plans"),
  adminUpdatePlan: (id: string, body: Partial<Pick<PlanInfo, "name" | "max_students" | "max_staff" | "features" | "price_monthly_uzs" | "is_active">>) =>
    api<PlanInfo>(`/admin/education/plans/${id}`, { method: "PATCH", body: json(body) }),
  adminSubscription: (c: string) => api<Subscription | null>(`/admin/education/centers/${c}/subscription`),
  adminSetSubscription: (c: string, body: { plan_slug: string; status: string; current_period_end: string | null; grace_days: number }) =>
    api<Subscription>(`/admin/education/centers/${c}/subscription`, { method: "PUT", body: json(body) }),
  adminCenters: () => api<AdminCenter[]>("/admin/education/centers"),
  adminUpdateCenter: (id: string, body: { status?: string; max_students?: number | null }) =>
    api<unknown>(`/admin/education/centers/${id}`, { method: "PATCH", body: json(body) }),
};

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : "Xatolik yuz berdi";
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "03.11.2026 18:01". Formatted by hand: Chromium's uz-UZ locale has no month names ("2026 M11 3"). */
export const dateTime = (iso: string | null) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const dateOnly = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
};
