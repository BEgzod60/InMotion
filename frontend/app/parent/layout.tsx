import { AdminProviders } from "@/components/admin/AdminProviders";
import { AppShell } from "@/components/layout/AppShell";

/** The parent portal uses the normal signed-in shell; there is no separate parent account type. */
export default function ParentLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      <AdminProviders>{children}</AdminProviders>
    </AppShell>
  );
}
