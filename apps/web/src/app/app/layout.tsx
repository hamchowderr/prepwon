import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AppearanceProvider } from "@/components/app/appearance";
import { APPEARANCE_SCRIPT, COOKIE, parseAppearance } from "@/lib/appearance";

export const metadata: Metadata = {
  title: { default: "Prepwon", template: "%s · Prepwon" },
  robots: { index: false, follow: false },
};

/** Everything under /app: the person's look, applied before the first paint. */
export default async function AppRootLayout({ children }: { children: React.ReactNode }) {
  const initial = parseAppearance((await cookies()).get(COOKIE)?.value);
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: APPEARANCE_SCRIPT }} />
      <AppearanceProvider initial={initial}>
        <div className="pw-app min-h-svh">{children}</div>
      </AppearanceProvider>
    </>
  );
}
