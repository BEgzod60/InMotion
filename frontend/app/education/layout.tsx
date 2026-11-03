import { AdminProviders } from "@/components/admin/AdminProviders";
import { AppShell } from "@/components/layout/AppShell";

/** Education lives inside the normal student shell (same header, sign-in
    guard and footer); AdminProviders only supplies the toast and confirm
    dialog hooks. */
export default function EducationLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      <AdminProviders>{children}</AdminProviders>
    </AppShell>
  );
}
