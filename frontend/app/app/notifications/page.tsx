import { ComingSoon } from "@/components/ui/ComingSoon";

export default function Page() {
  return (
    <ComingSoon
      icon="Bell"
      title="Bildirishnomalar"
      description="Eslatmalar va yangiliklar."
      missing="Bildirishnomalar uchun endpoint hali mavjud emas."
    />
  );
}
