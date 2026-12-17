import type { Metadata } from "next";
import { Instrument_Serif, Manrope } from "next/font/google";
import "./globals.css";

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-manrope",
  display: "swap",
});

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
    <html
      lang="en"
      className={`${instrumentSerif.variable} ${manrope.variable}`}
    >
      <body className="min-h-screen bg-[#FDF1EE]/40 font-sans text-[18px] leading-relaxed text-[#2D3B42] antialiased selection:bg-[#EF4623]/15 selection:text-[#2D3B42]">
        {children}
      </body>
    </html>
  );
}
