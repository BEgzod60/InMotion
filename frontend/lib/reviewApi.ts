import { api } from "@/lib/studentApi";

/** Mirrors app/schemas/review.py on the backend. */
export interface PublicReview {
  id: string;
  name: string;
  avatar_url: string | null;
  exam_label: string | null;
  rating: number;
  text: string;
  created_at: string;
}

export interface MyReview {
  id: string;
  rating: number;
  text: string;
  exam_label: string | null;
  is_published: boolean;
  created_at: string;
}

export interface ReviewInput {
  rating: number;
  text: string;
  exam_label: string | null;
}

export const reviewApi = {
  /** Public — no sign-in needed. */
  list: (limit = 12) => api<PublicReview[]>(`/reviews?limit=${limit}`),
  mine: () => api<MyReview | null>("/reviews/me"),
  save: (input: ReviewInput) =>
    api<MyReview>("/reviews/me", { method: "PUT", body: JSON.stringify(input) }),
};
