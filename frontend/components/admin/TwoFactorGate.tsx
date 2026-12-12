"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  Copy,
  KeyRound,
  LogOut,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { adminFetch, logout } from "@/lib/adminApi";
import type { UserOut } from "@/lib/studentApi";

interface TwoFactorStatus {
  enabled: boolean;
  verified: boolean;
  role: string;
}

interface TwoFactorSetup {
  secret: string;
  otpauth_url: string;
  qr_svg: string;
}

interface Props {
  user: UserOut;
  children: React.ReactNode;
}

export function TwoFactorGate({ user, children }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [setupData, setSetupData] = useState<TwoFactorSetup | null>(null);
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    checkStatus();
  }, []);

  async function checkStatus() {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch<TwoFactorStatus>("/2fa/status");
      setStatus(res);
      if (!res.enabled) {
        // Fetch setup data
        const setup = await adminFetch<TwoFactorSetup>("/2fa/setup", {
          method: "POST",
        });
        setSetupData(setup);
      }
    } catch (e: any) {
      setError(e.message || "2FA holatini tekshirishda xatolik yuz berdi");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (code.trim().length !== 6) {
      setError("6 xonali kodni kiriting");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await adminFetch("/2fa/verify", {
        method: "POST",
        body: JSON.stringify({ code: code.trim() }),
      });
      setStatus({ enabled: true, verified: true, role: user.role });
    } catch (e: any) {
      setError(e.message || "Kod noto'g'ri yoki muddati o'tgan");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEnable(e: React.FormEvent) {
    e.preventDefault();
    if (code.trim().length !== 6) {
      setError("6 xonali kodni kiriting");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await adminFetch("/2fa/enable", {
        method: "POST",
        body: JSON.stringify({ code: code.trim() }),
      });
      setStatus({ enabled: true, verified: true, role: user.role });
    } catch (e: any) {
      setError(e.message || "Kod noto'g'ri yoki muddati o'tgan");
    } finally {
      setSubmitting(false);
    }
  }

  function copySecret() {
    if (!setupData?.secret) return;
    navigator.clipboard.writeText(setupData.secret);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  async function handleLogout() {
    await logout();
    router.replace("/");
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm text-muted">Xavfsizlik tekshirilmoqda...</p>
        </div>
      </div>
    );
  }

  // If 2FA is verified, allow access to Admin Panel
  if (status?.verified) {
    return <>{children}</>;
  }

  // Case 1: 2FA is already enabled, prompt for 6-digit code
  if (status?.enabled && !status.verified) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg p-4">
        <div className="w-full max-w-md rounded-2xl border border-line bg-card p-7 shadow-xl">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <h1 className="text-xl font-bold text-ink">Ikki bosqichli tasdiqlash</h1>
            <p className="mt-1 text-sm text-muted">
              Admin paneliga kirish uchun <strong>Google Authenticator</strong> ilovangizdagi 6 xonali kodni kiriting.
            </p>
          </div>

          {error && (
            <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-sm text-rose-500">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleVerify} className="space-y-4">
            <div>
              <label htmlFor="totp-code" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">
                Tasdiqlash kodi
              </label>
              <input
                id="totp-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                autoFocus
                placeholder="000000"
                value={code}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setCode(val);
                }}
                className="w-full rounded-xl border border-line bg-bg px-4 py-3 text-center text-2xl font-bold tracking-[0.3em] text-ink outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || code.length !== 6}
              className="w-full rounded-xl bg-primary py-3 font-semibold text-white transition hover:bg-primary/90 disabled:opacity-50"
            >
              {submitting ? "Tekshirilmoqda..." : "Tasdiqlash va Kirish"}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-between border-t border-line pt-4 text-xs text-muted">
            <span>Admin: {user.name || user.email}</span>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 font-medium text-muted hover:text-rose-500"
            >
              <LogOut className="h-3.5 w-3.5" />
              Chiqish
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Case 2: 2FA is NOT enabled yet -> setup wizard
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-4 py-8">
      <div className="w-full max-w-lg rounded-2xl border border-line bg-card p-7 shadow-xl">
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-500">
            <KeyRound className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-ink">Google Authenticator (2FA) ni sozlash</h1>
          <p className="mt-1 text-sm text-muted">
            Admin paneli xavfsizligini ta'minlash uchun 2FA ulashingiz shart.
          </p>
        </div>

        {error && (
          <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-sm text-rose-500">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-4 text-sm text-ink">
          {/* Step 1 */}
          <div className="flex items-start gap-3 rounded-xl border border-line bg-bg/50 p-3.5">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
              1
            </div>
            <div>
              <p className="font-semibold">Ilovani o'rnating</p>
              <p className="text-xs text-muted">
                Telefoningizga <strong>Google Authenticator</strong> yoki <strong>Authy</strong> ilovasini yuklab oling.
              </p>
            </div>
          </div>

          {/* Step 2 */}
          <div className="flex flex-col gap-3 rounded-xl border border-line bg-bg/50 p-3.5">
            <div className="flex items-start gap-3">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                2
              </div>
              <div>
                <p className="font-semibold">QR kodni skanerlang yoki kalitni kiriting</p>
                <p className="text-xs text-muted">Ilovada "+" tugmasini bosib, QR kodni skaner qiling.</p>
              </div>
            </div>

            {setupData?.qr_svg && (
              <div className="flex flex-col items-center justify-center rounded-xl bg-white p-4">
                <div
                  className="h-44 w-44 [&>svg]:h-full [&>svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: setupData.qr_svg }}
                />
              </div>
            )}

            {setupData?.secret && (
              <div className="rounded-xl border border-line bg-bg p-3">
                <div className="mb-1 text-xs text-muted">Maxfiy kalit (Secret key):</div>
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono text-xs font-bold tracking-wider text-primary">
                    {setupData.secret}
                  </code>
                  <button
                    type="button"
                    onClick={copySecret}
                    className="flex shrink-0 items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1 text-xs font-medium hover:bg-card-hover"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? "Nusxalandi" : "Nusxa"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Step 3 */}
          <div className="flex flex-col gap-3 rounded-xl border border-line bg-bg/50 p-3.5">
            <div className="flex items-start gap-3">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                3
              </div>
              <div>
                <p className="font-semibold">Kodni tasdiqlang</p>
                <p className="text-xs text-muted">Ilovada chiqqan 6 xonali bir martalik kodni kiriting.</p>
              </div>
            </div>

            <form onSubmit={handleEnable} className="space-y-3 pt-1">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setCode(val);
                }}
                className="w-full rounded-xl border border-line bg-bg px-4 py-2.5 text-center text-xl font-bold tracking-[0.3em] text-ink outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
              />

              <button
                type="submit"
                disabled={submitting || code.length !== 6}
                className="w-full rounded-xl bg-primary py-2.5 font-semibold text-white transition hover:bg-primary/90 disabled:opacity-50"
              >
                {submitting ? "Faollashtirilmoqda..." : "Faollashtirish va Panelga kirish"}
              </button>
            </form>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
          <span>Admin: {user.name || user.email}</span>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-1.5 font-medium text-muted hover:text-rose-500"
          >
            <LogOut className="h-3.5 w-3.5" />
            Chiqish
          </button>
        </div>
      </div>
    </div>
  );
}
