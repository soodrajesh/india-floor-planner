import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "HomeSketch India — Floor Planner",
  applicationName: "HomeSketch",
  appleWebApp: { capable: true, title: "HomeSketch", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  description:
    "Plan Indian homes with BHK templates, sq ft measurements, Vastu compass, furniture, and export for architects.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // draw under the notch and home bar; the shell pads itself with env(safe-area-inset-*)
  viewportFit: "cover",
  themeColor: "#fbbf24",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
