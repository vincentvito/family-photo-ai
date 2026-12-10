"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import type { Photo } from "@/../db/schema";
import type { RosterPerson } from "@/lib/roster-queries";
import FaceCropDialog from "./FaceCropDialog";
import ReferencePhotoGuide from "./ReferencePhotoGuide";
import { ROSTER_NOTES_MAX_LENGTH } from "@/lib/roster-constants";
import { ROSTER_NOTES_TOO_LONG_MESSAGE } from "@/lib/roster-validation";
import { uploadRosterPhoto } from "@/lib/upload-client";

type Role = "adult" | "child" | "pet";

const NOTES_COPY: Record<Role, { label: string; placeholder: string; helper: string }> = {
  adult: {
    label: "Age & distinctive features",
    placeholder: "e.g. mid-30s, round glasses, short beard",
    helper: "Helps keep age and key details consistent in group photos.",
  },
  child: {
    label: "Age & distinctive features",
    placeholder: "e.g. 2-year-old toddler, curly brown hair",
    helper: "Helps preserve exact age and size so kids aren't aged up.",
  },
  pet: {
    label: "Species & breed",
    placeholder: "e.g. golden retriever, white chest patch",
    helper: "Helps keep breed, coat color, and size accurate.",
  },
};

export default function EditPersonDialog({
  person,
  currentPhoto,
  open,
  onClose,
  onChanged,
}: {
  person: RosterPerson;
  currentPhoto?: Photo | null;
  open: boolean;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const [name, setName] = useState(person.name);
  const [role, setRole] = useState<Role>(person.role as Role);
  const [notes, setNotes] = useState(person.notes ?? "");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoPreviewError, setPhotoPreviewError] = useState(false);
  const [loadingCurrentPhoto, setLoadingCurrentPhoto] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  const pickFile = (file: File) => {
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    setPhotoPreviewError(false);
  };

  const queueCrop = (file: File) => {
    setCropFile(file);
  };

  const cropCurrentPhoto = async () => {
    if (!currentPhoto) return;
    setError(null);
    setLoadingCurrentPhoto(true);
    try {
      const res = await fetch(`/api/images/${currentPhoto.id}`);
      if (!res.ok) {
        throw new Error(`Could not load current photo (${res.status}).`);
      }
      const blob = await res.blob();
      const type = blob.type || "image/jpeg";
      const extension = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
      queueCrop(new File([blob], `${person.name}-current-reference.${extension}`, { type }));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load current photo.");
    } finally {
      setLoadingCurrentPhoto(false);
    }
  };

  const submit = () => {
    setError(null);
    if (!name.trim()) {
      setError("Please add a name.");
      return;
    }
    if (notes.trim().length > ROSTER_NOTES_MAX_LENGTH) {
      setError(ROSTER_NOTES_TOO_LONG_MESSAGE);
      return;
    }
    start(async () => {
      try {
        const patch = await fetch(`/api/roster/people/${person.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            role,
            notes: notes.trim() || null,
          }),
        });
        if (!patch.ok) {
          const body = await patch.json().catch(() => ({}));
          throw new Error(body.error || "Could not save changes. Please try again.");
        }

        if (photoFile) {
          await uploadRosterPhoto(person.id, photoFile);
        }

        onChanged?.();
        onClose();
      } catch (e) {
        setError(
          e instanceof Error && e.message ? e.message : "Could not save changes. Please try again.",
        );
      }
    });
  };

  // Client-only — only run after hydration so we can read document.
  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            className="absolute inset-0 bg-[color:rgba(31,26,36,0.45)] backdrop-blur-[2px]"
            onClick={pending ? undefined : onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.div
            className="relative max-h-[92dvh] w-full max-w-lg overflow-auto rounded-[var(--radius-xl)] bg-[color:var(--color-bg-elevated)] p-8 shadow-[var(--shadow-xl)]"
            initial={{ y: 16, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 10, opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
          >
            <div className="flex items-center justify-between">
              <span className="chip chip-coral">
                <span className="dot dot-coral" />
                Edit My Family member
              </span>
              <button
                onClick={onClose}
                disabled={pending}
                aria-label="Close"
                className="spring-press inline-flex h-8 w-8 items-center justify-center rounded-full text-[color:var(--color-ink-muted)] hover:bg-[color:var(--color-line)] hover:text-[color:var(--color-ink)]"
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
            <h2 className="serif mt-3 text-3xl tracking-[-0.02em]">Edit {person.name}</h2>

            <div className="mt-7 space-y-6">
              <div>
                <label className="small-caps text-[color:var(--color-ink-muted)]">Name</label>
                <input
                  autoFocus
                  value={name}
                  disabled={pending}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && submit()}
                  className="serif mt-2 w-full rounded-[var(--radius-md)] border border-[color:var(--color-line-strong)] bg-[color:var(--color-bg)] px-4 py-3 text-2xl outline-none transition-all focus:border-[color:var(--color-coral)] focus:bg-[color:var(--color-bg-elevated)] focus:shadow-[var(--shadow-ring-coral)] disabled:opacity-50"
                />
              </div>

              <div>
                <label className="small-caps text-[color:var(--color-ink-muted)]">
                  Who are they?
                </label>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {(["adult", "child", "pet"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      disabled={pending}
                      onClick={() => setRole(r)}
                      className={`spring-press rounded-full px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] transition-all disabled:opacity-50 ${
                        role === r
                          ? "bg-[color:var(--color-ink)] text-[color:var(--color-bg)] shadow-[var(--shadow-sm)]"
                          : "bg-[color:var(--color-bg)] text-[color:var(--color-ink-muted)] border border-[color:var(--color-line-strong)] hover:border-[color:var(--color-ink)] hover:text-[color:var(--color-ink)]"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="edit-person-notes"
                    className="small-caps text-[color:var(--color-ink-muted)]"
                  >
                    {NOTES_COPY[role].label}{" "}
                    <span className="opacity-60 normal-case tracking-normal text-[0.7rem]">
                      (optional)
                    </span>
                  </label>
                  {notes.length > 0 && (
                    <span
                      className={`text-xs ${
                        notes.length >= 110
                          ? "text-[color:var(--color-coral-deep)]"
                          : "text-[color:var(--color-ink-faint)]"
                      }`}
                    >
                      {notes.length}/{ROSTER_NOTES_MAX_LENGTH}
                    </span>
                  )}
                </div>
                <input
                  id="edit-person-notes"
                  type="text"
                  value={notes}
                  maxLength={ROSTER_NOTES_MAX_LENGTH}
                  disabled={pending}
                  aria-describedby="edit-person-notes-help"
                  onChange={(e) => setNotes(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && submit()}
                  placeholder={NOTES_COPY[role].placeholder}
                  className="mt-2 w-full rounded-[var(--radius-md)] border border-[color:var(--color-line-strong)] bg-[color:var(--color-bg)] px-4 py-2 text-sm text-[color:var(--color-ink)] placeholder:text-[color:var(--color-ink-faint)] outline-none transition-all focus:border-[color:var(--color-coral)] focus:bg-[color:var(--color-bg-elevated)] focus:shadow-[var(--shadow-ring-coral)] disabled:opacity-50"
                />
                <p
                  id="edit-person-notes-help"
                  className="mt-1 text-xs text-[color:var(--color-ink-muted)]"
                >
                  {NOTES_COPY[role].helper}
                </p>
              </div>

              <div>
                <label className="small-caps text-[color:var(--color-ink-muted)]">
                  Reference photo{" "}
                  <span className="opacity-60 normal-case tracking-normal text-[0.7rem]">
                    {currentPhoto ? "(choose a new one to replace)" : "(optional)"}
                  </span>
                </label>
                <div className="mt-3">
                  <ReferencePhotoGuide compact />
                </div>
                <div className="mt-3 flex items-center gap-3">
                  {photoPreview && !photoPreviewError ? (
                    <div className="relative h-20 w-20 overflow-hidden rounded-[var(--radius-md)] border border-[color:var(--color-line-strong)] bg-[color:var(--color-bg-tinted-butter)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photoPreview}
                        alt="New reference preview"
                        className="h-full w-full object-contain"
                        onError={() => setPhotoPreviewError(true)}
                      />
                    </div>
                  ) : photoFile ? (
                    <div className="flex h-20 w-20 flex-col items-center justify-center rounded-[var(--radius-md)] border border-[color:var(--color-line-strong)] bg-[color:var(--color-bg-tinted-butter)] px-2 text-center text-[color:var(--color-ink-muted)]">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-5 w-5 shrink-0"
                        aria-hidden
                      >
                        <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2Z" />
                        <path d="M14 2v6h6" />
                      </svg>
                      <span className="mt-1 max-w-full truncate text-[0.65rem] font-semibold">
                        {photoFile.name}
                      </span>
                    </div>
                  ) : currentPhoto ? (
                    <div className="relative h-20 w-20 overflow-hidden rounded-[var(--radius-md)] border border-[color:var(--color-line-strong)] bg-[color:var(--color-bg-tinted-butter)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/images/${currentPhoto.id}?thumb=240`}
                        alt={`${person.name} current reference`}
                        className="h-full w-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="flex h-20 w-20 items-center justify-center rounded-[var(--radius-md)] border border-dashed border-[color:var(--color-line-strong)] text-[color:var(--color-ink-faint)]">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-5 w-5"
                      >
                        <path d="M12 5v14M5 12h14" />
                      </svg>
                    </div>
                  )}
                  <div className="flex flex-col items-start gap-1.5">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      disabled={pending || loadingCurrentPhoto}
                      className="btn btn-ghost btn-sm"
                    >
                      {photoFile ? "Pick a different photo" : "Choose new photo"}
                    </button>
                    {currentPhoto && !photoFile && (
                      <button
                        type="button"
                        onClick={cropCurrentPhoto}
                        disabled={pending || loadingCurrentPhoto}
                        className="btn btn-ghost btn-sm"
                      >
                        {loadingCurrentPhoto ? "Loading photo..." : "Crop current photo"}
                      </button>
                    )}
                    {photoFile && (
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoFile(null);
                          setPhotoPreview(null);
                          setPhotoPreviewError(false);
                          if (fileRef.current) fileRef.current.value = "";
                        }}
                        disabled={pending}
                        className="text-xs font-semibold text-[color:var(--color-ink-muted)] hover:text-[color:var(--color-coral-deep)] hover:underline"
                      >
                        Cancel new photo
                      </button>
                    )}
                  </div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) queueCrop(file);
                      e.target.value = "";
                    }}
                  />
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-[var(--radius-md)] border border-[color:var(--color-coral-soft)] bg-[color:var(--color-bg-tinted-coral)] px-4 py-3 text-sm text-[color:var(--color-coral-deep)]"
                >
                  {error}
                </p>
              )}
            </div>

            <div className="mt-8 flex items-center justify-end gap-3">
              <button
                onClick={onClose}
                disabled={pending}
                className="btn btn-ghost btn-sm"
                type="button"
              >
                Cancel
              </button>
              <button onClick={submit} disabled={pending} className="btn btn-coral" type="button">
                {pending ? "Saving…" : "Save changes"}
              </button>
            </div>
          </motion.div>
          {cropFile && (
            <FaceCropDialog
              key={`${cropFile.name}-${cropFile.lastModified}-${cropFile.size}`}
              file={cropFile}
              open
              busy={pending}
              onCancel={() => setCropFile(null)}
              onUseOriginal={(file) => {
                pickFile(file);
                setCropFile(null);
              }}
              onCrop={(file) => {
                pickFile(file);
                setCropFile(null);
              }}
            />
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
