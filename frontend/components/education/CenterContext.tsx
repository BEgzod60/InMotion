"use client";

import { createContext, useContext } from "react";
import type { MyCenter } from "@/lib/educationApi";

const Ctx = createContext<MyCenter | null>(null);
export const CenterProvider = Ctx.Provider;

/** The center whose panel is open, with the signed-in user's role in it. */
export function useCenter(): MyCenter {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCenter must be used inside the manage layout");
  return c;
}
