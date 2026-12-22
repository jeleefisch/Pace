import { DM_Mono, Manrope, Newsreader } from "next/font/google";
import AppShell from "@/components/layout/AppShell";
import { PaceDataProvider } from "@/components/data/PaceDataProvider";
import { ConfirmDialogProvider } from "@/components/ui/ConfirmDialogProvider";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
});

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
});

const dmMono = DM_Mono({
  variable: "--font-dm-mono",
  weight: ["400", "500"],
  subsets: ["latin"],
});

export const metadata = {
  title: "Pace | Personal Finance",
  description: "Pace brings your work, pay, and savings into one personal workspace.",
  manifest: "/pace.webmanifest",
  icons: {
    icon: "/pace-favicon.png",
    apple: "/pace-icon-180.png",
  },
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
