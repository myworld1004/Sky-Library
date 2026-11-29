import type { Metadata, Viewport } from "next";
import { AppProvider } from "@/components/AppProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sky Library",
  description: "표지를 찍으면 기록 끝! 아이의 독서 책장",
  applicationName: "Sky Library",
  appleWebApp: { capable: true, title: "Sky Library", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#2f8fdc",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full">
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
