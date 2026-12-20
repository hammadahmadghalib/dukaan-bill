import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dukaan Bill — Billing Software",
  description: "Pakistan ke dukaan-daron ke liye Roman Urdu billing software. Mobile Repair, Restaurant, Pharmacy. 2 din FREE, phir Rs. 1,500/month.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ur">
      <body>{children}</body>
    </html>
  );
}
