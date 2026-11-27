import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mordet på tomten – En stygg jul | Bjällerholms herrgård 1887",
  description: "Ett stämningsfullt mordgåtespel på Bjällerholms herrgård, julafton 1887. Håll dina hemligheter förtroliga.",
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#181B19",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="sv">
      <body>
        <div className="site-shell">{children}</div>
      </body>
    </html>
  );
}
