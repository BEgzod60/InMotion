import { ComingSoon } from "@/components/ui/ComingSoon";

export default function Page() {
  return (
    <ComingSoon
      icon="Award"
      title="Sertifikatlar"
      description="Yakunlangan kurs va imtihonlar sertifikatlari."
      missing="Sertifikat generatsiyasi uchun backend modeli hali yo'q."
    />
  );
}
