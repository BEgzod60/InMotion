import type { Notice } from "@/lib/educationApi";
import type { MessageKey } from "@/lib/i18n/messages";

type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

/**
 * Title and body of a server notification in the reader's language. The server
 * stores Uzbek text plus `params`; rows without params (older ones) and types
 * that carry user-written text (announcements) show the stored text.
 */
export function noticeText(n: Pick<Notice, "type" | "title" | "message" | "params">, t: T): { title: string; message: string } {
  const p = n.params;
  const stored = { title: n.title, message: n.message };
  if (!p) return stored;
  const v: Record<string, string | number> = {};
  for (const [k, val] of Object.entries(p)) if (val !== null && typeof val !== "boolean") v[k] = val;

  switch (n.type) {
    case "center_approved":
      return { title: t("edu.ntf.centerApproved"), message: t("edu.ntf.centerApprovedMsg", v) };
    case "center_rejected":
      return { title: t("edu.ntf.centerRejected"), message: p.note ? t("edu.ntf.centerRejectedNote", v) : t("edu.ntf.centerRejectedNoNote") };
    case "exam_announced":
      return { title: t("edu.ntf.examAnnounced", v), message: t("edu.ntf.examAnnouncedMsg", v) };
    case "exam_cancelled":
      return { title: t("edu.ntf.examCancelled", v), message: t("edu.ntf.examCancelledMsg") };
    case "center_invitation":
    case "group_invitation": {
      const head = p.role === "teacher" ? t("edu.ntf.invTeacher", v) : p.role === "admin" ? t("edu.ntf.invAdmin", v) : p.role === "group_manager" ? t("edu.ntf.invManager", v) : p.group ? t("edu.ntf.invGroup", v) : t("edu.ntf.invCenter", v);
      const test = p.test ? t("edu.ntf.invTest", v) : "";
      return { title: t("edu.ntf.invTitle", v), message: head + test + t("edu.ntf.invAsk") };
    }
    case "invitation_accepted":
      return { title: t("edu.ntf.accepted", { name: v.name ?? t("edu.st.user") }), message: t("edu.ntf.acceptedMsg", v) };
    case "test_assigned":
      return { title: t("edu.ntf.testAssigned", v), message: t("edu.ntf.testAssignedMsg", v) };
    case "result_published":
      return { title: t("edu.ntf.result", v), message: t("edu.ntf.resultMsg", v) + (p.percentage != null ? t("edu.ntf.resultPct", v) : "") };
    case "exam_starting_soon":
      return { title: t("edu.ntf.soon", v), message: t("edu.ntf.soonMsg", v) };
    case "exam_finished":
      if (p.kind === "results_ready") return { title: t("edu.ntf.ready", v), message: t("edu.ntf.readyMsg") };
      return {
        title: t("edu.ntf.finished", v),
        message: t("edu.ntf.finishedMsg", v) + (p.percentage != null ? t("edu.ntf.finishedPct", v) : p.missed ? t("edu.ntf.finishedMissed") : ""),
      };
    case "payment_success":
      return { title: t("edu.ntf.paySuccess", v), message: t("edu.ntf.paySuccessMsg", v) };
    case "payment_refunded":
      return { title: t("edu.ntf.payRefund"), message: t("edu.ntf.payRefundMsg", v) };
    case "parent_exam_scheduled":
      return { title: t("edu.ntf.pExamScheduled"), message: t("edu.ntf.pExamScheduledMsg", { child: v.child ?? "", title: v.title ?? "", date: v.date ?? "" }) };
    case "parent_exam_reminder":
      return { title: t("edu.ntf.pExamReminder"), message: t("edu.ntf.pExamReminderMsg", { child: v.child ?? "", title: v.title ?? "", time: v.time ?? "" }) };
    case "parent_test_completed":
      return { title: t("edu.ntf.pTestCompleted"), message: t("edu.ntf.pTestCompletedMsg", { child: v.child ?? "", title: v.title ?? "" }) };
    case "parent_result_published":
      return {
        title: t("edu.ntf.pResult"),
        message: t("edu.ntf.pResultMsg", { child: v.child ?? "", title: v.title ?? "" }) + (p.percentage != null ? t("edu.ntf.pResultPct", { percentage: v.percentage ?? "" }) : ""),
      };
    case "parent_announcement":
      return { title: t("edu.ntf.pAnnouncement"), message: t("edu.ntf.pAnnouncementMsg", { center: v.center ?? "", child: v.child ?? "" }) };
    case "parent_weekly_report":
      return { title: t("edu.ntf.pWeekly"), message: t("edu.ntf.pWeeklyMsg", { period: v.period ?? "" }) };
    case "parent_telegram_off":
      return { title: t("edu.ntf.pTgOff"), message: t("edu.ntf.pTgOffMsg") };
    case "guardian_request":
      return { title: t("edu.ntf.gRequest"), message: t("edu.ntf.gRequestMsg", { guardian: v.guardian ?? t("edu.st.user") }) };
    case "guardian_active":
      return { title: t("edu.ntf.gActive"), message: t("edu.ntf.gActiveMsg", { student: v.student ?? t("edu.st.student") }) };
    case "guardian_rejected":
      return { title: t("edu.ntf.gRejected"), message: t("edu.ntf.gRejectedMsg") };
    case "guardian_revoked":
      return { title: t("edu.ntf.gRevoked"), message: t("edu.ntf.gRevokedMsg", { name: v.name ?? t("edu.st.user") }) };
    case "guardian_confirm_needed":
      return { title: t("edu.ntf.gConfirm"), message: t("edu.ntf.gConfirmMsg", { guardian: v.guardian ?? t("edu.st.user"), student: v.student ?? t("edu.st.student") }) };
    case "guardian_linked":
      return { title: t("edu.ntf.gLinked"), message: t("edu.ntf.gLinkedMsg") };
    default:
      return stored;
  }
}
