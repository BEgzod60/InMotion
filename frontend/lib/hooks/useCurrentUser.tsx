"use client";

import { createContext, useContext } from "react";
import type { UserOut } from "@/lib/studentApi";

/**
 * The shell already fetches /users/me to render the header and sidebar;
 * pages read it from here instead of issuing the same request again.
 */
const CurrentUserContext = createContext<UserOut | null>(null);

export const CurrentUserProvider = CurrentUserContext.Provider;

export function useCurrentUser(): UserOut | null {
  return useContext(CurrentUserContext);
}
