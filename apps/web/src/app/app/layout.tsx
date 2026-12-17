import type { Metadata } from "next";
import { AppearanceProvider } from "@/components/app/appearance";
import { APPEARANCE_SCRIPT } from "@/lib/appearance";

export const metadata: Metadata = {
  title: { default: "Prepwon", template: "%s · Prepwon" },
  robots: { index: false, follow: false },
};

/** Everything under /app: the person's theme, applied before the first paint. */
export default function AppRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: APPEARANCE_SCRIPT }} />
      <AppearanceProvider>
        <div className="pw-app min-h-svh">{children}</div>
      </AppearanceProvider>
    </>
  );
}
