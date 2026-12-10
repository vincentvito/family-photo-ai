import { z } from "zod";
import { ROSTER_NAME_MAX_LENGTH, ROSTER_NOTES_MAX_LENGTH } from "@/lib/roster-constants";

export const ROSTER_NOTES_TOO_LONG_MESSAGE =
  "Details must be 120 characters or fewer. Shorten the note and try again.";

function normalizeRosterNotes(value: string): string {
  return value
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export const rosterNotesFieldSchema = z
  .union([z.string(), z.null()])
  .optional()
  .superRefine((val, ctx) => {
    if (typeof val === "string") {
      const normalized = normalizeRosterNotes(val);
      if (normalized.length > ROSTER_NOTES_MAX_LENGTH) {
        ctx.addIssue({
          code: "custom",
          message: ROSTER_NOTES_TOO_LONG_MESSAGE,
        });
      }
    }
  })
  .transform((val): string | null | undefined => {
    if (val === undefined || val === null) {
      return val;
    }
    const normalized = normalizeRosterNotes(val);
    return normalized.length > 0 ? normalized : null;
  });

export const rosterCreateBodySchema = z
  .object({
    name: z.string().trim().min(1).max(ROSTER_NAME_MAX_LENGTH),
    role: z.enum(["adult", "child", "pet"]),
    notes: rosterNotesFieldSchema,
  })
  .strict();

export const rosterPatchBodySchema = z
  .object({
    name: z.string().trim().min(1).max(ROSTER_NAME_MAX_LENGTH).optional(),
    role: z.enum(["adult", "child", "pet"]).optional(),
    notes: rosterNotesFieldSchema,
  })
  .strict();
