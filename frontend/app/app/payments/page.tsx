"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Clock3, CreditCard, XCircle } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAsync } from "@/lib/hooks/useAsync";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { dateTime } from "@/lib/educationApi";
import { paymentApi, PROVIDER_LABEL, som, STATUS_LABEL, type PaymentItem } from "@/lib/paymentApi";
import { subscriptionOf } from "@/lib/subscription";
import { PaymentBanner } from "@/features/premium/PaymentBanner";

/** After Payme/Click send the user back (?payment=<id>), poll until the webhook has landed. */
function ReturnBanner({ id, onSettled }: { id: string; onSettled: () => void }) {
  const [payment, setPayment] = useState<PaymentItem | null>(null);
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    let stop = false;
    let tries = 0;
    const tick = async () => {
      try {
        const p = await paymentApi.status(id);
        if (stop) return;
        setPayment(p);
        if (p.status !== "pending" || ++tries >= 20) {
          if (p.status === "pending") setGaveUp(true);
          else onSettled();
          return;
        }
      } catch {
        if (stop || ++tries >= 20) return;
      }
      window.setTimeout(tick, 3000);
    };
    void tick();
    return () => {
      stop = true;
    };
  }, [id, onSettled]);

  if (payment?.status === "paid")
    return (
      <div role="status" className="edu-pop mb-6 flex items-center gap-3 rounded-2xl border border-green-500/40 bg-green-500/10 p-4 text-ink">
        <CheckCircle2 className="h-6 w-6 shrink-0 text-green-600" />
        <p><b>To&apos;lov qabul qilindi.</b> {payment.plan_name} obunangiz faol.</p>
      </div>
    );
  if (payment && (payment.status === "cancelled" || payment.status === "refunded"))
    return (
      <div role="status" className="edu-pop mb-6 flex items-center gap-3 rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-ink">
        <XCircle className="h-6 w-6 shrink-0 text-red-500" />
        <p><b>To&apos;lov amalga oshmadi.</b> Pul yechilgan bo&apos;lsa, avtomatik qaytariladi.</p>
      </div>
    );
  return (
    <div role="status" className="mb-6 flex items-center gap-3 rounded-2xl border border-primary/40 bg-primary-tint p-4 text-ink">
      <Clock3 className={`h-6 w-6 shrink-0 text-primary ${gaveUp ? "" : "edu-tick"}`} />
      <p>{gaveUp ? "To'lov tasdig'i hali kelmadi. Bir necha daqiqadan keyin sahifani yangilang." : "To'lov tekshirilmoqda…"}</p>
    </div>
  );
}

function PaymentsInner() {
  const params = useSearchParams();
  const returned = params.get("payment");
  const user = useCurrentUser();
  const current = subscriptionOf(user);
  const [offset, setOffset] = useState(0);
  const history = useAsync(() => paymentApi.mine(10, offset), [offset]);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader icon="CreditCard" title="To'lovlar" description="Obuna va to'lovlar tarixi" actions={<Link href="/app/premium" className="btn-primary focusable">Obuna olish</Link>} />
      <div className="mb-6"><PaymentBanner compact /></div>
      {returned && <ReturnBanner id={returned} onSettled={history.reload} />}

      <section className="card edu-rise mb-6 flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <p className="text-sm text-muted">Joriy tarif</p>
          <p className="text-2xl font-extrabold text-ink">{current.label}</p>
        </div>
        <p className="text-sm text-muted">
          {user?.plan_expires_at && current.key !== "free" ? `${dateTime(user.plan_expires_at)} gacha amal qiladi` : "Faol obuna yo'q"}
        </p>
      </section>

      <h2 className="mb-3 text-lg font-bold text-ink">To&apos;lovlar tarixi</h2>
      {history.loading && !history.data ? (
        <div className="space-y-3"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div>
      ) : history.data && history.data.items.length === 0 ? (
        <EmptyState icon="CreditCard" title="To'lovlar yo'q" description="Obuna olganingizda to'lovlar shu yerda ko'rinadi." />
      ) : (
        <div className="card divide-y divide-line overflow-hidden">
          {history.data?.items.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="tint-blue flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"><CreditCard className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{p.plan_name} · {p.days} kun</p>
                  <p className="text-xs text-muted">{PROVIDER_LABEL[p.provider]} · {dateTime(p.paid_at ?? p.created_at)}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-bold tabular-nums text-ink">{som(p.amount)}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_LABEL[p.status].cls}`}>{STATUS_LABEL[p.status].label}</span>
              </div>
            </div>
          ))}
        </div>
      )}
      {history.data && history.data.total > 10 && (
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="btn-ghost focusable" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 10))}>Oldingi</button>
          <button type="button" className="btn-ghost focusable" disabled={offset + 10 >= history.data.total} onClick={() => setOffset(offset + 10)}>Keyingi</button>
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <PaymentsInner />
    </Suspense>
  );
}
