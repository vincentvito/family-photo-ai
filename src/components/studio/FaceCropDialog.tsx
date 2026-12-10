"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  CROP_ASPECT_RATIO,
  DEFAULT_CROP_ZOOM,
  MAX_CROP_ZOOM,
  MIN_CROP_ZOOM,
  OUTPUT_HEIGHT,
  OUTPUT_WIDTH,
  assessReferenceResolution,
  clampCropPan,
  computeCropMetrics,
  computeCropSourceRect,
  type CropPoint,
  type NaturalSize,
  type StageSize,
} from "@/lib/reference-crop";

const CROP_GRID_CELLS = Array.from({ length: 9 }, (_, index) => index);
const PREVIEW_DECODE_ERROR =
  "This image cannot be previewed here. Choose a JPEG, PNG, WebP, or HEIC photo, or upload it as-is.";

export default function FaceCropDialog({
  file,
  open,
  busy = false,
  allowUseOriginal = true,
  subjectRole = "adult",
  onCancel,
  onUseOriginal,
  onCrop,
}: {
  file: File;
  open: boolean;
  busy?: boolean;
  allowUseOriginal?: boolean;
  subjectRole?: "adult" | "child" | "pet";
  onCancel: () => void;
  onUseOriginal?: (file: File) => void;
  onCrop: (file: File) => void;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{ pointerId: number; start: CropPoint; pan: CropPoint } | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [imageSize, setImageSize] = useState<NaturalSize | null>(null);
  const [stageSize, setStageSize] = useState<StageSize>({ width: 320, height: 400 });
  const [pan, setPan] = useState<CropPoint>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(DEFAULT_CROP_ZOOM);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let url: string | null = null;
    try {
      url = URL.createObjectURL(file);
    } catch {
      url = null;
    }

    // Blob URL allocation is an external browser resource; keep its lifecycle in an effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSourceUrl(url);

    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    // Reset crop state when a newly selected file enters the same mounted crop dialog.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setImageSize(null);
    setPan({ x: 0, y: 0 });
    setZoom(DEFAULT_CROP_ZOOM);
    setError(null);
  }, [file]);

  useEffect(() => {
    if (!open) return;
    const stage = stageRef.current;
    if (!stage) return;

    const syncSize = () => {
      const width = Math.max(240, Math.round(stage.getBoundingClientRect().width));
      const height = Math.round(width / CROP_ASPECT_RATIO);
      setStageSize((current) =>
        current.width === width && current.height === height ? current : { width, height },
      );
    };
    syncSize();

    const observer = new ResizeObserver(syncSize);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [open]);

  const metrics = useMemo(
    () => (imageSize ? computeCropMetrics(imageSize, stageSize, zoom) : null),
    [imageSize, stageSize, zoom],
  );

  const cropRect = useMemo(
    () => (imageSize && metrics ? computeCropSourceRect(imageSize, stageSize, metrics, pan) : null),
    [imageSize, stageSize, metrics, pan],
  );

  const cropResolution = useMemo(
    () =>
      cropRect ? assessReferenceResolution(cropRect.sourceWidth, cropRect.sourceHeight) : null,
    [cropRect],
  );

  const naturalResolution = useMemo(
    () => (imageSize ? assessReferenceResolution(imageSize.width, imageSize.height) : null),
    [imageSize],
  );

  const isTooSmall =
    naturalResolution?.status === "too-small" || cropResolution?.status === "too-small";

  const clampPan = useCallback(
    (next: CropPoint) => (metrics ? clampCropPan(next, metrics, stageSize) : next),
    [metrics, stageSize],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel, open]);

  if (typeof document === "undefined") return null;

  const boundedPan = cropRect ? cropRect.clampedPan : pan;
  const imageX = cropRect ? cropRect.imageX : 0;
  const imageY = cropRect ? cropRect.imageY : 0;

  const finishCrop = () => {
    if (!file || !imageSize || !metrics || !cropRect || !imageRef.current) return;
    if (cropResolution?.status === "too-small" || naturalResolution?.status === "too-small") return;

    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT_WIDTH;
    canvas.height = OUTPUT_HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setError("Could not prepare the crop.");
      return;
    }

    ctx.drawImage(
      imageRef.current,
      cropRect.sourceX,
      cropRect.sourceY,
      cropRect.sourceWidth,
      cropRect.sourceHeight,
      0,
      0,
      OUTPUT_WIDTH,
      OUTPUT_HEIGHT,
    );

    canvas.toBlob((blob) => {
      if (!blob) {
        setError("Could not prepare the crop.");
        return;
      }
      const croppedName = file.name.replace(/\.[^.]+$/, "") || "reference-photo";
      onCrop(new File([blob], `${croppedName}-reference-crop.png`, { type: "image/png" }));
    }, "image/png");
  };

  const body = (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto overscroll-contain p-0 sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="face-crop-title"
        >
          <motion.div
            className="absolute inset-0 bg-[color:rgba(31,26,36,0.58)] backdrop-blur-[3px]"
            onClick={busy ? undefined : onCancel}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.div
            className="relative my-auto grid max-h-none w-full max-w-4xl overflow-visible rounded-t-[var(--radius-xl)] bg-[color:var(--color-bg-elevated)] shadow-[var(--shadow-xl)] sm:max-h-[92vh] sm:rounded-[var(--radius-xl)] md:grid-cols-[minmax(0,1fr)_20rem] md:overflow-hidden"
            initial={{ y: 22, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 10, opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
          >
            <div className="min-h-0 bg-[color:var(--color-bg-dark)] p-3 pb-3 sm:p-6 md:overflow-auto">
              <div
                ref={stageRef}
                className="relative mx-auto aspect-[4/5] w-full max-w-[min(32svh,18rem)] touch-none overflow-hidden rounded-[var(--radius-md)] bg-[color:var(--color-line-dark)] sm:max-w-[min(58vh,32rem)]"
                onPointerDown={(event) => {
                  if (!metrics || busy) return;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  dragRef.current = {
                    pointerId: event.pointerId,
                    start: { x: event.clientX, y: event.clientY },
                    pan: boundedPan,
                  };
                }}
                onPointerMove={(event) => {
                  const drag = dragRef.current;
                  if (!drag || drag.pointerId !== event.pointerId) return;
                  setPan(
                    clampPan({
                      x: drag.pan.x + event.clientX - drag.start.x,
                      y: drag.pan.y + event.clientY - drag.start.y,
                    }),
                  );
                }}
                onPointerUp={(event) => {
                  if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
                }}
                onPointerCancel={() => {
                  dragRef.current = null;
                }}
              >
                {sourceUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    ref={imageRef}
                    src={sourceUrl}
                    alt="Selected reference"
                    draggable={false}
                    onLoad={(event) => {
                      const img = event.currentTarget;
                      setImageSize({ width: img.naturalWidth, height: img.naturalHeight });
                      setError(null);
                    }}
                    onError={() => setError(PREVIEW_DECODE_ERROR)}
                    className="absolute left-0 top-0 max-w-none select-none"
                    style={
                      metrics
                        ? {
                            width: metrics.width,
                            height: metrics.height,
                            transform: `translate3d(${imageX}px, ${imageY}px, 0)`,
                          }
                        : undefined
                    }
                  />
                )}
                <div className="pointer-events-none absolute inset-0 border-[3px] border-white/95 shadow-[inset_0_0_0_999px_rgba(31,26,36,0.2)]" />
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                  {CROP_GRID_CELLS.map((index) => (
                    <span key={index} className="border border-white/15" />
                  ))}
                </div>
                {subjectRole !== "pet" && (
                  <svg
                    viewBox="0 0 400 500"
                    aria-hidden="true"
                    data-testid="head-shoulders-guide"
                    className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-[0_1px_2px_rgba(31,26,36,0.65)]"
                  >
                    <ellipse
                      cx="200"
                      cy="185"
                      rx="96"
                      ry="120"
                      fill="none"
                      stroke="rgba(255, 255, 255, 0.58)"
                      strokeWidth="2.5"
                      strokeDasharray="8 6"
                    />
                    <path
                      d="M 56 460 C 56 356 114 318 200 318 C 286 318 344 356 344 460"
                      fill="none"
                      stroke="rgba(255, 255, 255, 0.58)"
                      strokeWidth="2.5"
                      strokeDasharray="8 6"
                      strokeLinecap="round"
                    />
                  </svg>
                )}
              </div>
              <p className="mx-auto mt-3 max-w-[26rem] text-center text-[0.72rem] font-medium leading-snug text-white/72 sm:max-w-[32rem] sm:text-xs">
                {subjectRole === "pet"
                  ? "Drag and zoom so your pet's face is centered and clear."
                  : "Center the face clearly in the frame — tight close-ups are great as-is."}
              </p>
            </div>

            <div className="flex min-h-0 flex-col p-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6 md:overflow-auto">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="chip chip-coral">
                    <span className="dot dot-coral" />
                    Reference check
                  </span>
                  <h2
                    id="face-crop-title"
                    className="serif mt-2 text-[1.7rem] leading-none sm:mt-3 sm:text-3xl"
                  >
                    Adjust photo
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onCancel}
                  disabled={busy}
                  aria-label="Close dialog"
                  className="spring-press inline-flex h-8 w-8 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[color:var(--color-ink-muted)] hover:bg-[color:var(--color-line)] hover:text-[color:var(--color-ink)] disabled:opacity-50 sm:min-h-0 sm:min-w-0"
                >
                  <CloseIcon />
                </button>
              </div>

              <div className="mt-4 rounded-[var(--radius-md)] border border-[color:var(--color-line)] bg-[color:var(--color-bg)] p-3 sm:mt-7 sm:border-0 sm:bg-transparent sm:p-0">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="face-crop-zoom"
                    className="text-sm font-semibold text-[color:var(--color-ink)] sm:small-caps sm:text-[color:var(--color-ink-muted)]"
                  >
                    Zoom
                  </label>
                  <span className="text-xs font-medium text-[color:var(--color-ink-muted)]">
                    Pinch or drag photo
                  </span>
                </div>
                <input
                  id="face-crop-zoom"
                  type="range"
                  min={MIN_CROP_ZOOM}
                  max={MAX_CROP_ZOOM}
                  step={0.01}
                  value={zoom}
                  disabled={!metrics || busy}
                  onChange={(event) => setZoom(Number(event.target.value))}
                  className="mt-2 w-full accent-[color:var(--color-coral)] sm:mt-3"
                />
              </div>

              {isTooSmall ? (
                <p
                  role="alert"
                  className="mt-4 rounded-[var(--radius-md)] border border-[color:var(--color-coral-soft)] bg-[color:var(--color-bg-tinted-coral)] p-3 text-sm text-[color:var(--color-coral-deep)]"
                >
                  Photo is too small (minimum 256×256px). Zoom out or choose a higher-resolution
                  photo.
                </p>
              ) : cropResolution?.status === "low-res" ? (
                <p
                  role="status"
                  className="mt-4 rounded-[var(--radius-md)] border border-[#fae7b7] bg-[color:var(--color-bg-tinted-butter)] p-3 text-sm text-[#6b4f12]"
                >
                  This crop is low resolution ({cropResolution.width}×{cropResolution.height}px).
                  Zoom out or choose a sharper photo for clearer likeness.
                </p>
              ) : null}

              {error ? (
                <p
                  role="alert"
                  className="mt-4 rounded-[var(--radius-md)] border border-[color:var(--color-coral-soft)] bg-[color:var(--color-bg-tinted-coral)] p-3 text-sm text-[color:var(--color-coral-deep)]"
                >
                  {error}
                </p>
              ) : !sourceUrl ? (
                <p
                  role="alert"
                  className="mt-4 rounded-[var(--radius-md)] border border-[color:var(--color-coral-soft)] bg-[color:var(--color-bg-tinted-coral)] p-3 text-sm text-[color:var(--color-coral-deep)]"
                >
                  {PREVIEW_DECODE_ERROR}
                </p>
              ) : null}

              <div className="sticky bottom-0 z-10 mt-4 bg-[color:var(--color-bg-elevated)] pt-2 pb-[env(safe-area-inset-bottom)] sm:mt-auto sm:pt-6">
                <button
                  type="button"
                  onClick={finishCrop}
                  disabled={!metrics || busy || isTooSmall}
                  className="btn btn-coral w-full"
                >
                  {busy ? "Processing..." : "Use crop"}
                </button>
                {allowUseOriginal && onUseOriginal && (
                  <button
                    type="button"
                    onClick={() => onUseOriginal(file)}
                    disabled={busy || naturalResolution?.status === "too-small"}
                    className="btn btn-ghost btn-sm mt-2 w-full"
                  >
                    Use full photo
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCancel}
                  disabled={busy}
                  className="mt-2 w-full rounded-full px-4 py-2 text-sm font-semibold text-[color:var(--color-ink-muted)] transition-colors hover:text-[color:var(--color-ink)] disabled:opacity-50"
                >
                  Choose again
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return createPortal(body, document.body);
}

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
      <path
        d="M2 2L12 12M12 2L2 12"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
