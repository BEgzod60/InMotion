"use client";

import { useEffect, useState } from "react";
import { isMiniApp } from "@/lib/telegram";

/** True only inside the Telegram Mini App; false on the server and first paint. */
export function useIsMiniApp(): boolean {
  const [inside, setInside] = useState(false);
  useEffect(() => setInside(isMiniApp()), []);
  return inside;
}
