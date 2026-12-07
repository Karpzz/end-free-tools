/**
 * Client-safe types for the vision director: the take is split into parts,
 * and each part carries 3-5 ready-to-apply graphic ideas.
 */

import type { GradeAdjust, GradeLookId } from "@/lib/edit-grade";
import type { EditPopup } from "@/lib/edit-overlay";

export type GraphicIdea = {
  id: string;
  /** Short name shown on the card, e.g. "Checklist of the 3 mistakes". */
  label: string;
  /** One line on why this graphic helps here. */
  why: string;
  popup: EditPopup;
};

export type IdeaBeat = {
  id: string;
  start: number;
  end: number;
  /** What the speaker says in this part. */
  spoken: string;
  /** Director's one-line read of the part. */
  summary: string;
  /** Source time of the still the director looked at. */
  frameT: number;
  /** Concrete stock search for a cutaway, when one would help. */
  broll: string;
  ideas: GraphicIdea[];
};

export type GradeSuggestion = {
  look: GradeLookId;
  adjust: Partial<GradeAdjust>;
  reason: string;
};

export type EditIdeasPlan = {
  beats: IdeaBeat[];
  grade: GradeSuggestion | null;
  /** True when the model saw video frames, false for transcript-only. */
  vision: boolean;
  model: string;
  createdAt: string;
};

/** URL for the still the director looked at for a part. */
export function beatFrameUrl(jobId: string, t: number): string {
  return `/api/editing/frame?jobId=${jobId}&t=${t.toFixed(2)}`;
}
