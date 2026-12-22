import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie",
  description: "Order food by chatting, in 6 Indian cities.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-stone-50 text-stone-900 antialiased">
        <main className="mx-auto max-w-md px-5 py-12">
          <p className="mb-8 text-lg font-semibold text-green-800">
            Twiggy Genie
          </p>
          {children}
        </main>
      </body>
    </html>
  );
}
