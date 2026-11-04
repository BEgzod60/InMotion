import { AdminProviders } from "@/components/admin/AdminProviders";
import { ParentNav } from "@/components/education/ParentNav";
import { AppShell } from "@/components/layout/AppShell";

/** The parent portal uses the normal signed-in shell; there is no separate parent account type. */
export default function ParentLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      <AdminProviders>
        <div className="mx-auto w-full max-w-4xl"><ParentNav /></div>
        {children}
      </AdminProviders>
    </AppShell>
  );
}
