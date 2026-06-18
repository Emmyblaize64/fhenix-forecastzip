import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import { Web3Provider } from "@/components/layout/Web3Provider";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Toaster } from "@/components/ui/toaster";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: {
    default: "Fhenix Forecast — Fhenix Prediction Market",
    template: "%s | Fhenix Forecast",
  },
  description:
    "Seal your token predictions with FHE encryption. Reveal at unlock. Earn ranking points based on accuracy.",
  keywords: ["Fhenix", "FHE", "prediction market", "crypto", "leaderboard", "blockchain"],
  openGraph: {
    title: "Fhenix Forecast",
    description: "Encrypted crypto predictions on Fhenix CoFHE.",
    type: "website",
    siteName: "Fhenix Forecast",
    images: [{ url: "/icon-512.png", width: 512, height: 512, alt: "Fhenix Forecast" }],
  },
  twitter: {
    card: "summary",
    title: "Fhenix Forecast",
    description: "Encrypted crypto predictions on Fhenix CoFHE.",
    images: ["/icon-512.png"],
  },
  icons: {
    icon: [
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
    shortcut: ["/favicon.ico"],
  },
  manifest: "/site.webmanifest",
};

export const viewport = {
  themeColor: "#00263d",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} font-sans min-h-screen flex flex-col`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <Web3Provider>
            <Navbar />
            <main className="flex-1">{children}</main>
            <Footer />
            <Toaster />
          </Web3Provider>
        </ThemeProvider>
      </body>
    </html>
  );
}
