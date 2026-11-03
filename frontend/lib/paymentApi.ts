import { api } from "@/lib/studentApi";

export interface PaymentItem {
  id: string;
  plan_name: string;
  days: number;
  amount: number;
  provider: "payme" | "click";
  status: "pending" | "paid" | "cancelled" | "refunded";
  created_at: string;
  paid_at: string | null;
}

export const paymentApi = {
  providers: () => api<{ payme: boolean; click: boolean }>("/payments/providers"),
  checkout: (plan_slug: string, provider: "payme" | "click") =>
    api<{ payment_id: string; url: string; amount: number }>("/payments/checkout", {
      method: "POST",
      body: JSON.stringify({ plan_slug, provider }),
    }),
  mine: (limit = 20, offset = 0) =>
    api<{ total: number; limit: number; offset: number; items: PaymentItem[] }>(`/payments/me?limit=${limit}&offset=${offset}`),
  status: (id: string) => api<PaymentItem>(`/payments/${id}`),
};

export const PROVIDER_LABEL: Record<PaymentItem["provider"], string> = { payme: "Payme", click: "Click" };
export const STATUS_LABEL: Record<PaymentItem["status"], { label: string; cls: string }> = {
  pending: { label: "Kutilmoqda", cls: "tint-amber" },
  paid: { label: "To'langan", cls: "tint-green" },
  cancelled: { label: "Bekor qilingan", cls: "tint-pink" },
  refunded: { label: "Qaytarilgan", cls: "tint-violet" },
};

export const som = (n: number) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} so'm`;
