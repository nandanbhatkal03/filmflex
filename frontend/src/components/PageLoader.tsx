import { Loader2 } from "lucide-react";

/** Shown while a page's code chunk downloads. */
export default function PageLoader({ fullScreen = false }: { fullScreen?: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center justify-center ${fullScreen ? "min-h-screen bg-filmflex-secondary" : "py-20"}`}
    >
      <Loader2 className="h-8 w-8 animate-spin text-filmflex-primary-text" aria-hidden="true" />
      <span className="sr-only">Loading page…</span>
    </div>
  );
}
