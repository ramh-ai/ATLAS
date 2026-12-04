import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { LanguageProvider } from "@/components/LanguageProvider";
import type { AppLang } from "@/lib/i18n";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Université Badji Mokhtar Annaba • PUI – R6 Manifestations scientifiques",
  description:
    "Plateforme universitaire complète du cycle de vie des manifestations scientifiques : proposition, validation N2/N3, appels à communications en double-aveugle, inscriptions, paiement, badges et attestations.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const rawLang = cookieStore.get("pui_lang")?.value;
  const initialLang: AppLang =
    rawLang === "en" || rawLang === "ar" || rawLang === "fr" ? rawLang : "fr";
  const initialTheme = cookieStore.get("pui_theme")?.value === "dark" ? "dark" : "light";

  return (
    <html
      lang={initialLang}
      dir={initialLang === "ar" ? "rtl" : "ltr"}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased ${
        initialTheme === "dark" ? "dark" : ""
      }`}
    >
      <body className="min-h-full bg-white text-slate-900 font-sans flex flex-col">
        <LanguageProvider initialLang={initialLang} initialTheme={initialTheme}>
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
