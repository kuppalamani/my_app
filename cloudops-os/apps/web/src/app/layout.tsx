import type { Metadata, Viewport } from "next";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "@fontsource/poppins/500-italic.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Manikanta Kuppala · Cloud Operations Engineer", template: "%s · Manikanta Kuppala" },
  description: "Cloud Operations Engineer building reliable, observable, secure, and cost-efficient cloud platforms.",
  robots: { index: true, follow: true },
};
export const viewport: Viewport = { themeColor: "#050505", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] btn btn-primary">Skip to content</a>
        <div className="layer-bg" aria-hidden />
        {children}
      </body>
    </html>
  );
}
