import { ComingSoon } from "@/components/ui/ComingSoon";

export default function Page() {
  return (
    <ComingSoon
      icon="Library"
      title="Savollar banki"
      description="Mavzu bo'yicha alohida savollar ustida mashq."
      missing="Savollar banki talaba uchun ochiq endpoint talab qiladi. Hozircha savollar faqat test ichida va admin panelda mavjud."
    />
  );
}
