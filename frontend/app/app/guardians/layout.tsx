import { AdminProviders } from "@/components/admin/AdminProviders";

/** Supplies the toast and confirm hooks this page uses. */
export default function GuardiansLayout({ children }: { children: React.ReactNode }) {
  return <AdminProviders>{children}</AdminProviders>;
}
