/**
 * Client for /api/v1/assistant/chat.
 *
 * The AI key never reaches the browser: this only talks to our own API, and
 * the reply carries links that the server already checked against the real
 * route table. The call goes through `api()` so a signed-in POST carries the
 * CSRF header and an expired session is refreshed like everywhere else.
 */

import { api, ApiError } from "@/lib/authClient";

export interface AssistantTurn {
  role: "user" | "assistant";
  content: string;
}

export interface AssistantLink {
  label: string;
  href: string;
}

export interface AssistantReply {
  reply: string;
  links: AssistantLink[];
  source: "ai" | "offline";
}

export class AssistantError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function assistantChat(
  message: string,
  history: AssistantTurn[],
  lang: "uz" | "ru" | "en",
): Promise<AssistantReply> {
  try {
    return await api<AssistantReply>("/assistant/chat", {
      method: "POST",
      body: JSON.stringify({ message, history: history.slice(-8), lang }),
    });
  } catch (error) {
    if (error instanceof ApiError) throw new AssistantError(error.status, error.message);
    throw new AssistantError(0, "network");
  }
}
