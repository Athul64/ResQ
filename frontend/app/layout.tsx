import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ResQ – AI-Powered Medical Emergency Assistance System",
  description:
    "Intelligent Assistance When Every Second Matters. Informational preliminary emergency support, red-flag detection, first-aid guidance, and nearby hospital finder.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
