import { Suspense } from "react";
import StudioClient from "@/components/studio/StudioClient";

export const metadata = {
  title: "Studio | FotoKita",
};

export default function StudioPage() {
  return (
    <Suspense fallback={<div className="studio-root min-h-screen" />}>
      <StudioClient />
    </Suspense>
  );
}
