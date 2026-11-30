import type { Metadata } from "next";
import { APP_DESC, IDLE_TITLE } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  title: IDLE_TITLE,
  description: APP_DESC,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN">
      <body data-mode="idle">{children}</body>
    </html>
  );
}
