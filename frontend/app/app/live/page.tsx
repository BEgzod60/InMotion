import { ComingSoon } from "@/components/ui/ComingSoon";

export default function Page() {
  return (
    <ComingSoon
      icon="Video"
      title="Jonli darslar"
      description="Ustozlar bilan jonli mashg'ulotlar jadvali."
      missing="Jonli darslar uchun backend endpoint hali mavjud emas — jadval va video ulanishi qo'shilgandan so'ng shu sahifa real ma'lumot bilan to'ladi."
    />
  );
}
