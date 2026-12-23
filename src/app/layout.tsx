import type { Metadata, Viewport } from "next";
import "@fontsource-variable/anek-latin/wdth.css";
import "@fontsource-variable/anek-devanagari";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Twiggy Genie", template: "%s · Twiggy Genie" },
  description:
    "Order food by just asking. Genie knows your diet, your allergies and your budget, in 6 Indian cities.",
};

export const viewport: Viewport = { themeColor: "#ffc42e" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
