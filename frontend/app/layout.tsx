import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "katex/dist/katex.min.css";
import "./globals.css";
import { LanguageProvider } from "@/components/providers/LanguageProvider";
import { AssistantWidget } from "@/components/assistant/AssistantWidget";

export const metadata: Metadata = {
  metadataBase: new URL("https://inmotion.uz"),
  title: {
    default: "InMotion — Imtihonlarga tayyorgarlik (SAT, IELTS, Milliy sertifikat)",
    template: "%s | InMotion",
  },
  description:
    "SAT, IELTS, Milliy sertifikat, DTM va boshqa imtihonlarga onlayn tayyorlaning. Real testlar, mock imtihonlar, batafsil tahlil va natijalar.",
  keywords: [
    "InMotion",
    "inmotion.uz",
    "SAT tayyorgarlik",
    "IELTS test",
    "Milliy sertifikat",
    "onlayn test",
    "mock exam",
    "imtihonlar",
    "savollar banki",
    "talaba",
    "abituriyent",
  ],
  authors: [{ name: "InMotion", url: "https://inmotion.uz" }],
  creator: "InMotion",
  publisher: "InMotion",
  alternates: {
    canonical: "https://inmotion.uz",
    languages: {
      "uz": "https://inmotion.uz",
    },
  },
  category: "education",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/m-logo.png", type: "image/png", sizes: "512x489" },
      { url: "/icon.png", type: "image/png", sizes: "192x192" },
    ],
    shortcut: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
  manifest: "/manifest.json",
  openGraph: {
    title: "InMotion — Imtihonlarga tayyorgarlik",
    description:
      "SAT, IELTS, Milliy sertifikat, DTM va boshqa imtihonlarga onlayn tayyorlaning. Real testlar, mock imtihonlar, batafsil tahlil va natijalar.",
    url: "https://inmotion.uz",
    siteName: "InMotion",
    images: [
      {
        url: "/m-logo.png",
        width: 512,
        height: 489,
        alt: "InMotion Logo",
      },
    ],
    locale: "uz_UZ",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "InMotion — Imtihonlarga tayyorgarlik",
    description:
      "SAT, IELTS, Milliy sertifikat, DTM va boshqa imtihonlarga onlayn tayyorlaning. Real testlar, mock imtihonlar, batafsil tahlil va natijalar.",
    images: ["/m-logo.png"],
  },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": "https://inmotion.uz/#website",
      "url": "https://inmotion.uz",
      "name": "InMotion",
      "description":
        "SAT, IELTS, Milliy sertifikat va boshqa imtihonlarga bitta platformada tayyorlaning.",
      "potentialAction": {
        "@type": "SearchAction",
        "target": "https://inmotion.uz/search?q={search_term_string}",
        "query-input": "required name=search_term_string",
      },
      "inLanguage": "uz",
    },
    {
      "@type": "EducationalOrganization",
      "@id": "https://inmotion.uz/#organization",
      "name": "InMotion",
      "url": "https://inmotion.uz",
      "logo": "https://inmotion.uz/m-logo.png",
      "description":
        "SAT, IELTS, Milliy sertifikat va boshqa imtihonlarga onlayn tayyorgarlik platformasi",
      "sameAs": ["https://t.me/inmotion_uz"],
    },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz" data-theme="light" suppressHydrationWarning>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{if(localStorage.getItem("inmotion_theme")==="dark")document.documentElement.setAttribute("data-theme","dark")}catch(e){}',
          }}
        />
        <noscript>
          <style>{".reveal{opacity:1!important;transform:none!important}"}</style>
        </noscript>
      </head>
      <body className="min-h-screen bg-bg text-base text-ink antialiased">
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
        <LanguageProvider>
          {children}
          {/* Floating help assistant: on every page, in every account state. */}
          <AssistantWidget />
        </LanguageProvider>
      </body>
    </html>
  );
}
