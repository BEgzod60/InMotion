import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "katex/dist/katex.min.css";
import "./globals.css";
import { LanguageProvider } from "@/components/providers/LanguageProvider";

export const metadata: Metadata = {
  title: "UPScore",
  description:
    "SAT, IELTS, Milliy sertifikat va boshqa imtihonlarga bitta platformada tayyorlaning.",
  icons: {
    icon: "/site-logo-rgb.png",
    shortcut: "/site-logo-rgb.png",
    apple: "/site-logo-rgb.png",
  },
};

// viewport-fit=cover lets the bottom tab bar use the phone's safe-area inset.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz" data-theme="light" suppressHydrationWarning>
      <head>
        {/* Apply the saved theme before first paint so a dark-mode visitor
            does not see a white flash while React hydrates. Static string,
            no user input. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{if(localStorage.getItem("upscore_theme")==="dark")document.documentElement.setAttribute("data-theme","dark")}catch(e){}',
          }}
        />
        {/* Scroll-revealed sections start hidden and are released by an
            IntersectionObserver. With scripting off nothing would ever
            release them, so show everything up front instead. */}
        <noscript>
          <style>{".reveal{opacity:1!important;transform:none!important}"}</style>
        </noscript>
      </head>
      <body className="min-h-screen bg-bg text-base text-ink antialiased">
        {/* Defines window.Telegram.WebApp inside the Telegram Mini App; a
            harmless no-op in a normal browser. */}
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
