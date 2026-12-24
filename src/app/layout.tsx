import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Genie } from "@/components/art/genie";
import { DARK_BAR, LIGHT_BARS, LOOK_COOKIE, lookFromText } from "@/domain/look";
import "@fontsource-variable/anek-latin/wdth.css";
import "@fontsource-variable/anek-devanagari";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Twiggy Genie", template: "%s · Twiggy Genie" },
  description:
    "Order food by just asking. Genie knows your diet, your allergies and your budget, in 6 Indian cities.",
};

const getLook = async () => lookFromText((await cookies()).get(LOOK_COOKIE)?.value);

export async function generateViewport(): Promise<Viewport> {
  const { mode, colour } = await getLook();
  if (mode === "dark") return { themeColor: DARK_BAR };
  if (mode === "light") return { themeColor: LIGHT_BARS[colour] };
  return {
    themeColor: [
      { media: "(prefers-color-scheme: light)", color: LIGHT_BARS[colour] },
      { media: "(prefers-color-scheme: dark)", color: DARK_BAR },
    ],
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { mode, colour } = await getLook();
  return (
    <html lang="en" data-mode={mode} data-colour={colour}>
      <body className="min-h-dvh">
        {children}
        {/* Plays once per visit, above the page that is already there. */}
        <div className="splash" aria-hidden="true">
          <div className="splash-genie">
            <Genie mood="happy" />
          </div>
        </div>
      </body>
    </html>
  );
}
