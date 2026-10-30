"use client";

/**
 * Telegram Mini App glue — tech spec: "Ochilishda expand(), test davomida
 * enableClosingConfirmation() va disableVerticalSwipes()", plus BackButton
 * wired to an exit confirmation rather than the question navigation.
 */

interface TelegramWebApp {
  initData: string;
  expand: () => void;
  ready: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  enableClosingConfirmation?: () => void;
  disableClosingConfirmation?: () => void;
  disableVerticalSwipes?: () => void;
  enableVerticalSwipes?: () => void;
  BackButton?: {
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function getWebApp(): TelegramWebApp | null {
  if (typeof window === "undefined") return null;
  return window.Telegram?.WebApp ?? null;
}

export function isMiniApp(): boolean {
  const app = getWebApp();
  return Boolean(app?.initData);
}

export function initMiniApp(): void {
  const app = getWebApp();
  if (!app) return;
  app.ready();
  app.expand();
  // Match the Telegram chrome to the page instead of its default grey.
  // Without this a downward swipe at the top collapses the Mini App, which
  // reads as the page jittering while scrolling.
  app.disableVerticalSwipes?.();
  app.setHeaderColor?.("bg_color");
  app.setBackgroundColor?.("bg_color");
}

/** Call when an exam module starts, so a stray swipe can't close the app. */
export function lockForExam(onExitRequest: () => void): () => void {
  const app = getWebApp();
  if (!app) return () => undefined;

  app.enableClosingConfirmation?.();
  app.disableVerticalSwipes?.();
  app.BackButton?.show();
  app.BackButton?.onClick(onExitRequest);

  return () => {
    app.disableClosingConfirmation?.();
    app.BackButton?.offClick(onExitRequest);
    app.BackButton?.hide();
  };
}
