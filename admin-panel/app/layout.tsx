import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dukaan Bill Admin",
  robots: { index: false, follow: false, noarchive: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ur">
      <body>{children}</body>
    </html>
  );
}
