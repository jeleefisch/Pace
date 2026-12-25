import localFont from "next/font/local";
import AppShell from "@/components/layout/AppShell";
import { PaceDataProvider } from "@/components/data/PaceDataProvider";
import { ConfirmDialogProvider } from "@/components/ui/ConfirmDialogProvider";
import "./globals.css";

const manrope = localFont({
  src: "../../public/fonts/manrope-latin.woff2",
  variable: "--font-manrope",
  display: "swap",
});

const newsreader = localFont({
  src: "../../public/fonts/newsreader-latin.woff2",
  variable: "--font-newsreader",
  display: "swap",
});

const dmMono = localFont({
  src: [
    { path: "../../public/fonts/dm-mono-regular-latin.woff2", weight: "400", style: "normal" },
    { path: "../../public/fonts/dm-mono-medium-latin.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-dm-mono",
  display: "swap",
});

export const metadata = {
  title: "Pace | Personal Finance",
  description: "Pace brings your work, pay, and savings into one personal workspace.",
  manifest: "/pace.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Pace",
  },
  icons: {
    icon: "/pace-favicon.png",
    apple: "/pace-icon-180.png",
  },
};

export const viewport = {
  viewportFit: "cover",
  themeColor: "#382b50",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${newsreader.variable} ${dmMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <PaceDataProvider>
          <ConfirmDialogProvider>
            <AppShell>{children}</AppShell>
          </ConfirmDialogProvider>
        </PaceDataProvider>
      </body>
    </html>
  );
}
