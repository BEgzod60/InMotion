import { LoadingScreen } from "@/components/ui/LoadingScreen";

/** Between-page loading inside the student area: the header stays, the content area shows the mascot. */
export default function StudentAreaLoading() {
  return <LoadingScreen fullscreen={false} />;
}
