"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { uploadRosterPhoto } from "@/lib/upload-client";
import { ROSTER_NAME_MAX_LENGTH, ROSTER_NOTES_MAX_LENGTH } from "@/lib/roster-constants";
import { ROSTER_NOTES_TOO_LONG_MESSAGE } from "@/lib/roster-validation";
import {
  OUTPUT_HEIGHT,
  OUTPUT_WIDTH,
  assessReferenceResolution,
  type ResolutionStatus,
} from "@/lib/reference-crop";
import FaceCropDialog from "./FaceCropDialog";
import ReferencePhotoGuide from "./ReferencePhotoGuide";

type Role = "adult" | "child" | "pet";
type DraftStatus = "idle" | "saving" | "done" | "error";
type CropStatus = "needs-crop" | "cropped" | "too-small";

type PersonDraft = {
  id: string;
  file: File;
  previewUrl: string;
  name: string;
  role: Role;
  notes: string;
  status: DraftStatus;
  error: string | null;
  cropStatus: CropStatus;
  width: number | null;
  height: number | null;
  resolutionStatus: ResolutionStatus | null;
};

const MAX_BULK_PEOPLE = 10;
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const BULK_TOO_SMALL_ERROR =
  "Photo is smaller than 256×256px. Remove it and pick a higher-resolution photo.";
const BULK_NOTES_PLACEHOLDER: Record<Role, string> = {
  adult: "e.g. mid-30s, round glasses",
  child: "e.g. 2-year-old toddler",
  pet: "e.g. golden retriever",
};

function fileStem(fileName: string) {
  return fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .slice(0, ROSTER_NAME_MAX_LENGTH);
}

function createDraft(file: File): PersonDraft {
  return {
    id: `${file.name}-${file.lastModified}-${file.size}-${crypto.randomUUID()}`,
    file,
    previewUrl: URL.createObjectURL(file),
    name: fileStem(file.name),
    role: "adult",
    notes: "",
    status: "idle",
    error: null,
    cropStatus: "needs-crop",
    width: null,
    height: null,
    resolutionStatus: null,
  };
}

function probeImageDimensions(
  previewUrl: string,
): Promise<{ width: number; height: number } | null> {
  if (typeof Image === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
      } else {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = previewUrl;
  });
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
) {
  const queue = [...items];
  const runners = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length > 0) {
      const item = queue.shift();
      if (item) await worker(item);
    }
  });
  await Promise.all(runners);
}

export default function BulkAddPeopleDialog({
  onChanged,
  onNotice,
  isAuthenticated,
}: {
  onChanged?: () => void;
  onNotice?: (message: string) => void;
  isAuthenticated: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState<PersonDraft[]>([]);
  const [activeCropDraftId, setActiveCropDraftId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const draftsRef = useRef<PersonDraft[]>([]);

  const remainingSlots = MAX_BULK_PEOPLE - drafts.length;
  const completedCount = drafts.filter((draft) => draft.status === "done").length;
  const validDrafts = drafts.filter((draft) => draft.cropStatus !== "too-small");
  const framedCount = validDrafts.filter((draft) => draft.cropStatus === "cropped").length;
  const nextUnframedDraft =
    drafts.find((draft) => draft.status !== "done" && draft.cropStatus === "needs-crop") ?? null;
  const hasTooSmallDraft = drafts.some(
    (draft) => draft.status !== "done" && draft.cropStatus === "too-small",
  );
  const activeCropDraft = activeCropDraftId
    ? (drafts.find((draft) => draft.id === activeCropDraftId) ?? null)
    : null;
  const hasRowsToSave = drafts.some((draft) => draft.status !== "done");
  const canSave = drafts.length > 0 && hasRowsToSave && !pending;

  const invalidMessage = useMemo(() => {
    const editableDrafts = drafts.filter((draft) => draft.status !== "done");
    if (editableDrafts.some((draft) => !draft.name.trim())) return "Every person needs a name.";
    if (editableDrafts.some((draft) => draft.name.trim().length > ROSTER_NAME_MAX_LENGTH)) {
      return `Names must be ${ROSTER_NAME_MAX_LENGTH} characters or fewer.`;
    }
    if (editableDrafts.some((draft) => draft.notes.trim().length > ROSTER_NOTES_MAX_LENGTH)) {
      return ROSTER_NOTES_TOO_LONG_MESSAGE;
    }
    return null;
  }, [drafts]);

  useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);

  useEffect(() => {
    return () => {
      draftsRef.current.forEach((draft) => URL.revokeObjectURL(draft.previewUrl));
    };
  }, []);

  const addFiles = (fileList: FileList | File[]) => {
    const selected = Array.from(fileList);
    const imageFiles = selected.filter((file) => ACCEPTED_IMAGE_TYPES.includes(file.type));
    const nextFiles = imageFiles.slice(0, remainingSlots);

    if (selected.length > imageFiles.length) {
      setError("Some files were skipped because they were not supported image types.");
    } else if (selected.length > nextFiles.length) {
      setError(`Only ${MAX_BULK_PEOPLE} people can be added at a time.`);
    } else {
      setError(null);
    }

    if (nextFiles.length === 0) return;
    const createdDrafts = nextFiles.map(createDraft);
    setDrafts((current) => [...current, ...createdDrafts]);

    createdDrafts.forEach((draft) => {
      void probeImageDimensions(draft.previewUrl).then((dims) => {
        if (!dims) return;
        const assessment = assessReferenceResolution(dims.width, dims.height);
        setDrafts((current) =>
          current.map((item) => {
            if (item.id !== draft.id || item.cropStatus !== "needs-crop") return item;
            if (assessment.status === "too-small") {
              return {
                ...item,
                width: dims.width,
                height: dims.height,
                cropStatus: "too-small",
                resolutionStatus: "too-small",
                error: BULK_TOO_SMALL_ERROR,
              };
            }
            return {
              ...item,
              width: dims.width,
              height: dims.height,
              resolutionStatus: assessment.status,
            };
          }),
        );
        if (assessment.status === "too-small") {
          setActiveCropDraftId((currentId) => (currentId === draft.id ? null : currentId));
        }
      });
    });
  };

  const updateDraft = (
    id: string,
    patch: Partial<Pick<PersonDraft, "name" | "role" | "notes">>,
  ) => {
    setDrafts((current) =>
      current.map((draft) =>
        draft.id === id
          ? {
              ...draft,
              ...patch,
              error: draft.cropStatus === "too-small" ? draft.error : null,
              status: "idle",
            }
          : draft,
      ),
    );
  };

  const removeDraft = (id: string) => {
    setActiveCropDraftId((currentId) => (currentId === id ? null : currentId));
    setDrafts((current) => {
      const draft = current.find((item) => item.id === id);
      if (draft) URL.revokeObjectURL(draft.previewUrl);
      return current.filter((item) => item.id !== id);
    });
  };

  const handleCropComplete = (croppedFile: File) => {
    if (!activeCropDraftId) return;
    const targetId = activeCropDraftId;
    const nextUrl = URL.createObjectURL(croppedFile);
    let nextUnframedId: string | null = null;

    for (const item of draftsRef.current) {
      if (item.id === targetId) {
        URL.revokeObjectURL(item.previewUrl);
        continue;
      }
      if (!nextUnframedId && item.status !== "done" && item.cropStatus === "needs-crop") {
        nextUnframedId = item.id;
      }
    }

    setDrafts((current) =>
      current.map((item) =>
        item.id === targetId
          ? {
              ...item,
              file: croppedFile,
              previewUrl: nextUrl,
              cropStatus: "cropped",
              resolutionStatus: "ok",
              width: OUTPUT_WIDTH,
              height: OUTPUT_HEIGHT,
              error: null,
              status: "idle",
            }
          : item,
      ),
    );
    setActiveCropDraftId(nextUnframedId);
  };

  const resetAndClose = () => {
    drafts.forEach((draft) => URL.revokeObjectURL(draft.previewUrl));
    setDrafts([]);
    setActiveCropDraftId(null);
    setError(null);
    setOpen(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const close = () => {
    if (pending) return;
    resetAndClose();
  };

  const saveAll = async () => {
    setError(null);
    if (hasTooSmallDraft || nextUnframedDraft !== null) {
      return;
    }
    if (invalidMessage) {
      setError(invalidMessage);
      return;
    }

    const toSave = drafts.filter((draft) => draft.status !== "done");
    setPending(true);
    let saved = 0;
    let failed = 0;

    // Keep logged-out bulk saves sequential so the temp roster cookie is
    // established before the next person/upload pair starts. Authenticated
    // users do not have that cookie race, so they keep faster parallel saves.
    await runWithConcurrency(toSave, isAuthenticated ? 3 : 1, async (draft) => {
      setDrafts((current) =>
        current.map((item) =>
          item.id === draft.id ? { ...item, status: "saving", error: null } : item,
        ),
      );

      try {
        const displayName = draft.name.trim();
        const res = await fetch("/api/roster/people", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: displayName,
            role: draft.role,
            notes: draft.notes.trim() || null,
          }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || `HTTP ${res.status}`);
        }

        const { person } = (await res.json()) as { person: { id: string } };
        await uploadRosterPhoto(person.id, draft.file);
        saved += 1;
        setDrafts((current) =>
          current.map((item) =>
            item.id === draft.id ? { ...item, status: "done", error: null } : item,
          ),
        );
      } catch (saveError) {
        failed += 1;
        setDrafts((current) =>
          current.map((item) =>
            item.id === draft.id
              ? {
                  ...item,
                  status: "error",
                  error: saveError instanceof Error ? saveError.message : "Could not add person.",
                }
              : item,
          ),
        );
      }
    });

    setPending(false);
    if (saved > 0) onChanged?.();

    if (failed === 0) {
      onNotice?.(
        `Added ${saved} ${saved === 1 ? "person" : "people"} to My Family with reference photos.`,
      );
      resetAndClose();
      return;
    }

    onNotice?.(
      saved > 0
        ? `Added ${saved} ${saved === 1 ? "person" : "people"}. ${failed} need a retry.`
        : `${failed} ${failed === 1 ? "person needs" : "people need"} a retry.`,
    );
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn btn-ghost">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4"
          aria-hidden
        >
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
        Add multiple
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              className="absolute inset-0 bg-[color:rgba(31,26,36,0.45)] backdrop-blur-[2px]"
              onClick={close}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
            <motion.div
              className="relative flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-[var(--radius-xl)] bg-[color:var(--color-bg-elevated)] shadow-[var(--shadow-xl)]"
              initial={{ y: 16, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 10, opacity: 0, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 320, damping: 28 }}
            >
              <div className="border-b border-[color:var(--color-line)] px-5 py-5 sm:px-7">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <span className="chip chip-coral">
                      <span className="dot dot-coral" />
                      Add My Family members
                    </span>
                    <h2 className="serif mt-3 text-3xl tracking-[-0.02em]">Add up to 10 people</h2>
                  </div>
                  <button
                    type="button"
                    onClick={close}
                    disabled={pending}
                    aria-label="Close dialog"
                    className="spring-press inline-flex h-8 w-8 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[color:var(--color-ink-muted)] hover:bg-[color:var(--color-line)] hover:text-[color:var(--color-ink)] disabled:opacity-50 sm:min-h-0 sm:min-w-0"
                  >
                    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
                      <path
                        d="M2 2L12 12M12 2L2 12"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>
                </div>
              </div>

              <div className="overflow-auto px-5 py-5 sm:px-7">
                <label
                  className={`spring-press flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-lg)] border border-dashed border-[color:var(--color-line-strong)] bg-[color:var(--color-bg)] px-5 py-6 text-center transition-all ${
                    remainingSlots > 0 && !pending
                      ? "hover:border-[color:var(--color-coral)] hover:bg-[color:var(--color-bg-tinted-coral)]"
                      : "cursor-not-allowed opacity-55"
                  }`}
                  onDragOver={(event) => {
                    event.preventDefault();
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (remainingSlots > 0 && !pending) addFiles(event.dataTransfer.files);
                  }}
                >
                  <input
                    ref={fileRef}
                    type="file"
                    accept={ACCEPTED_IMAGE_TYPES.join(",")}
                    multiple
                    disabled={remainingSlots === 0 || pending}
                    className="hidden"
                    onChange={(event) => {
                      if (event.target.files) addFiles(event.target.files);
                      event.target.value = "";
                    }}
                  />
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[color:var(--color-bg-tinted-butter)] text-[color:var(--color-coral-deep)]">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-5 w-5"
                      aria-hidden
                    >
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </span>
                  <span className="font-semibold text-[color:var(--color-ink)]">
                    Choose or drop reference photos
                  </span>
                  <span className="text-sm text-[color:var(--color-ink-muted)]">
                    {drafts.length === 0
                      ? "Up to 10 photos per batch. You'll frame each person's face and shoulders before adding them to My Family."
                      : remainingSlots > 0
                        ? `${remainingSlots} ${remainingSlots === 1 ? "slot" : "slots"} left in this batch`
                        : "Batch limit reached"}
                  </span>
                </label>

                {drafts.length === 0 && (
                  <div className="mt-4">
                    <ReferencePhotoGuide compact />
                  </div>
                )}

                {drafts.length > 0 && (
                  <div className="mt-5 space-y-3">
                    {drafts.map((draft, index) => (
                      <div
                        key={draft.id}
                        className="grid gap-3 rounded-[var(--radius-lg)] border border-[color:var(--color-line)] bg-[color:var(--color-bg)] p-3 shadow-[var(--shadow-sm)] sm:grid-cols-[80px_minmax(0,1fr)_130px_auto]"
                      >
                        <button
                          type="button"
                          onClick={() => setActiveCropDraftId(draft.id)}
                          disabled={
                            pending || draft.status === "done" || draft.cropStatus === "too-small"
                          }
                          aria-label={
                            draft.cropStatus === "cropped"
                              ? `Re-frame ${draft.name || `person ${index + 1}`}`
                              : `Frame ${draft.name || `person ${index + 1}`}`
                          }
                          className="relative h-[100px] w-20 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border border-[color:var(--color-line-strong)] bg-[color:var(--color-bg-tinted-butter)] disabled:cursor-default"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={draft.previewUrl}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        </button>
                        <label className="block">
                          <span className="small-caps text-[color:var(--color-ink-muted)]">
                            Name
                          </span>
                          <input
                            value={draft.name}
                            maxLength={ROSTER_NAME_MAX_LENGTH}
                            disabled={pending || draft.status === "done"}
                            onChange={(event) =>
                              updateDraft(draft.id, { name: event.target.value })
                            }
                            placeholder={`Person ${index + 1}`}
                            className="mt-1 w-full rounded-[var(--radius-md)] border border-[color:var(--color-line-strong)] bg-[color:var(--color-bg-elevated)] px-3 py-2 outline-none transition-all focus:border-[color:var(--color-coral)] focus:shadow-[var(--shadow-ring-coral)] disabled:opacity-70"
                          />
                        </label>
                        <label className="block">
                          <span className="small-caps text-[color:var(--color-ink-muted)]">
                            Role
                          </span>
                          <select
                            value={draft.role}
                            disabled={pending || draft.status === "done"}
                            onChange={(event) =>
                              updateDraft(draft.id, { role: event.target.value as Role })
                            }
                            className="mt-1 w-full rounded-[var(--radius-md)] border border-[color:var(--color-line-strong)] bg-[color:var(--color-bg-elevated)] px-3 py-2 outline-none transition-all focus:border-[color:var(--color-coral)] disabled:opacity-70"
                          >
                            <option value="adult">adult</option>
                            <option value="child">child</option>
                            <option value="pet">pet</option>
                          </select>
                        </label>
                        <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-end">
                          <StatusPill status={draft.status} cropStatus={draft.cropStatus} />
                          <div className="flex items-center gap-3 sm:flex-col sm:items-end sm:gap-1.5">
                            {draft.status !== "done" && draft.cropStatus === "needs-crop" && (
                              <button
                                type="button"
                                onClick={() => setActiveCropDraftId(draft.id)}
                                disabled={pending}
                                className="btn btn-ghost btn-sm"
                              >
                                Frame photo
                              </button>
                            )}
                            {draft.status !== "done" && draft.cropStatus === "cropped" && (
                              <button
                                type="button"
                                onClick={() => setActiveCropDraftId(draft.id)}
                                disabled={pending}
                                className="text-xs font-semibold text-[color:var(--color-ink-muted)] hover:text-[color:var(--color-ink)] disabled:opacity-50"
                              >
                                Re-frame
                              </button>
                            )}
                            {draft.status !== "done" && (
                              <button
                                type="button"
                                onClick={() => removeDraft(draft.id)}
                                disabled={pending}
                                className="text-xs font-semibold text-[color:var(--color-ink-muted)] hover:text-[color:var(--color-coral-deep)] hover:underline disabled:opacity-50"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="sm:col-span-4">
                          <div className="flex items-baseline justify-between gap-2">
                            <label
                              htmlFor={`bulk-person-notes-${draft.id}`}
                              className="small-caps text-[color:var(--color-ink-muted)]"
                            >
                              {draft.role === "pet" ? "Species & breed" : "Details"}{" "}
                              <span className="opacity-60 normal-case tracking-normal text-[0.7rem]">
                                (optional)
                              </span>
                            </label>
                            {draft.notes.length > 0 && (
                              <span
                                className={`text-xs ${
                                  draft.notes.length >= 110
                                    ? "text-[color:var(--color-coral-deep)]"
                                    : "text-[color:var(--color-ink-faint)]"
                                }`}
                              >
                                {draft.notes.length}/{ROSTER_NOTES_MAX_LENGTH}
                              </span>
                            )}
                          </div>
                          <input
                            id={`bulk-person-notes-${draft.id}`}
                            type="text"
                            value={draft.notes}
                            maxLength={ROSTER_NOTES_MAX_LENGTH}
                            disabled={pending || draft.status === "done"}
                            onChange={(event) =>
                              updateDraft(draft.id, { notes: event.target.value })
                            }
                            placeholder={BULK_NOTES_PLACEHOLDER[draft.role]}
                            className="mt-1 w-full rounded-[var(--radius-md)] border border-[color:var(--color-line-strong)] bg-[color:var(--color-bg-elevated)] px-3 py-2 text-sm text-[color:var(--color-ink)] placeholder:text-[color:var(--color-ink-faint)] outline-none transition-all focus:border-[color:var(--color-coral)] focus:shadow-[var(--shadow-ring-coral)] disabled:opacity-70"
                          />
                        </div>
                        {draft.cropStatus !== "too-small" &&
                          draft.resolutionStatus === "low-res" && (
                            <p
                              role="status"
                              className="rounded-[var(--radius-sm)] border border-[#fae7b7] bg-[color:var(--color-bg-tinted-butter)] px-2.5 py-1.5 text-xs text-[#6b4f12] sm:col-span-4"
                            >
                              Low resolution — results may be less sharp.
                            </p>
                          )}
                        {draft.error && (
                          <p
                            role="alert"
                            className="text-sm text-[color:var(--color-coral-deep)] sm:col-span-4"
                          >
                            {draft.error}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {(error || invalidMessage) && (
                  <p
                    role="alert"
                    className="mt-4 rounded-[var(--radius-md)] bg-[color:var(--color-bg-tinted-coral)] px-4 py-3 text-sm text-[color:var(--color-coral-deep)]"
                  >
                    {error || invalidMessage}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-3 border-t border-[color:var(--color-line)] px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:flex-row sm:items-center sm:justify-between sm:px-7 sm:pb-4">
                <p className="text-sm text-[color:var(--color-ink-muted)]">
                  {completedCount > 0
                    ? `${completedCount}/${drafts.length} saved`
                    : drafts.length === 0
                      ? "Review names and frame each person before adding them to My Family."
                      : nextUnframedDraft !== null
                        ? `${framedCount} of ${validDrafts.length} photos framed — frame each person for best likeness.`
                        : `All ${validDrafts.length} photos framed and ready to add to My Family.`}
                </p>
                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={close}
                    disabled={pending}
                    className="btn btn-ghost btn-sm"
                  >
                    Cancel
                  </button>
                  {nextUnframedDraft !== null ? (
                    <button
                      type="button"
                      onClick={() => setActiveCropDraftId(nextUnframedDraft.id)}
                      disabled={pending}
                      className="btn btn-coral"
                    >
                      Frame next photo
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={saveAll}
                      disabled={!canSave || hasTooSmallDraft || Boolean(invalidMessage)}
                      className="btn btn-coral"
                    >
                      {pending ? "Adding..." : "Add people"}
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {activeCropDraft && (
        <FaceCropDialog
          open
          file={activeCropDraft.file}
          allowUseOriginal={false}
          subjectRole={activeCropDraft.role}
          onCancel={() => setActiveCropDraftId(null)}
          onCrop={handleCropComplete}
        />
      )}
    </>
  );
}

function StatusPill({ status, cropStatus }: { status: DraftStatus; cropStatus: CropStatus }) {
  if (status === "saving") {
    return <span className="chip chip-butter">saving</span>;
  }
  if (status === "done") {
    return <span className="chip chip-sage">done</span>;
  }
  if (status === "error") {
    return <span className="chip chip-coral">retry</span>;
  }
  if (cropStatus === "too-small") {
    return <span className="chip chip-coral">Too small</span>;
  }
  if (cropStatus === "cropped") {
    return <span className="chip chip-sage">Framed</span>;
  }
  return <span className="chip chip-butter">Needs framing</span>;
}
