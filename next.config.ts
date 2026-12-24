import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

/**
 * Only our own files may load, and no other site may show ours in a frame.
 * Next.js puts small scripts inside the page, so those stay allowed. React
 * escapes all text, and no page inserts raw HTML.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  // React needs eval for its error screens, in development only.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const SECURITY_HEADERS = {
  "Content-Security-Policy": CONTENT_SECURITY_POLICY,
  // The same rule as frame-ancestors, for old browsers.
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
  "Cross-Origin-Opener-Policy": "same-origin",
  // Voice needs the microphone, and the profile page can use your location.
  "Permissions-Policy": "microphone=(self), geolocation=(self), camera=(), payment=(), usb=()",
};

const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: async () => [
    {
      source: "/:path*",
      headers: Object.entries(SECURITY_HEADERS).map(([key, value]) => ({ key, value })),
    },
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
