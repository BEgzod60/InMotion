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
    app.enableVerticalSwipes?.();
    app.BackButton?.offClick(onExitRequest);
    app.BackButton?.hide();
  };
}
