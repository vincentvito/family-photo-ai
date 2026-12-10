export const OUTPUT_WIDTH = 1024;
export const OUTPUT_HEIGHT = 1280;
export const CROP_ASPECT_RATIO = OUTPUT_WIDTH / OUTPUT_HEIGHT;

export const MIN_CROP_ZOOM = 1;
export const MAX_CROP_ZOOM = 3;
export const DEFAULT_CROP_ZOOM = 1;

export const MIN_REFERENCE_DIMENSION = 256;
export const RECOMMENDED_REFERENCE_DIMENSION = 512;

export const SERVER_TOO_SMALL_ERROR =
  "Photo must be at least 256×256px. Choose a larger, clearer photo and try again.";

export type CropPoint = {
  x: number;
  y: number;
};

export type NaturalSize = {
  width: number;
  height: number;
};

export type StageSize = {
  width: number;
  height: number;
};

export type CropMetrics = {
  baseScale: number;
  scale: number;
  effectiveZoom: number;
  width: number;
  height: number;
  baseX: number;
  baseY: number;
};

export type CropSourceRect = {
  sourceX: number;
  sourceY: number;
  sourceWidth: number;
  sourceHeight: number;
  imageX: number;
  imageY: number;
  clampedPan: CropPoint;
};

export type ResolutionStatus = "ok" | "low-res" | "too-small";

export type ResolutionAssessment = {
  width: number;
  height: number;
  minDim: number;
  status: ResolutionStatus;
};

export function computeCropMetrics(
  imageSize: NaturalSize,
  stageSize: StageSize,
  zoom: number,
): CropMetrics {
  const safeZoom = Number.isFinite(zoom) ? zoom : MIN_CROP_ZOOM;
  const effectiveZoom = Math.min(MAX_CROP_ZOOM, Math.max(MIN_CROP_ZOOM, safeZoom));
  const baseScale = Math.max(
    stageSize.width / imageSize.width,
    stageSize.height / imageSize.height,
  );
  const scale = baseScale * effectiveZoom;
  const width = imageSize.width * scale;
  const height = imageSize.height * scale;
  const baseX = (stageSize.width - width) / 2;
  const baseY = (stageSize.height - height) / 2;

  return {
    baseScale,
    scale,
    effectiveZoom,
    width,
    height,
    baseX,
    baseY,
  };
}

export function clampCropPan(
  next: CropPoint,
  metrics: CropMetrics,
  stageSize: StageSize,
): CropPoint {
  const minX = stageSize.width - metrics.width - metrics.baseX;
  const maxX = -metrics.baseX;
  const minY = stageSize.height - metrics.height - metrics.baseY;
  const maxY = -metrics.baseY;

  const rawX = minX > maxX ? 0 : Math.min(maxX, Math.max(minX, next.x));
  const rawY = minY > maxY ? 0 : Math.min(maxY, Math.max(minY, next.y));

  return {
    x: rawX === 0 ? 0 : rawX,
    y: rawY === 0 ? 0 : rawY,
  };
}

export function computeCropSourceRect(
  imageSize: NaturalSize,
  stageSize: StageSize,
  metrics: CropMetrics,
  pan: CropPoint,
): CropSourceRect {
  const clampedPan = clampCropPan(pan, metrics, stageSize);
  const imageX = metrics.baseX + clampedPan.x;
  const imageY = metrics.baseY + clampedPan.y;
  const sourceX = Math.max(0, -imageX / metrics.scale);
  const sourceY = Math.max(0, -imageY / metrics.scale);
  const sourceWidth = Math.min(stageSize.width / metrics.scale, imageSize.width - sourceX);
  const sourceHeight = Math.min(stageSize.height / metrics.scale, imageSize.height - sourceY);

  return {
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    imageX,
    imageY,
    clampedPan,
  };
}

export function assessReferenceResolution(width: number, height: number): ResolutionAssessment {
  const roundedWidth = Math.max(0, Math.round(width));
  const roundedHeight = Math.max(0, Math.round(height));
  const minDim = Math.min(roundedWidth, roundedHeight);
  const status: ResolutionStatus =
    minDim < MIN_REFERENCE_DIMENSION
      ? "too-small"
      : minDim < RECOMMENDED_REFERENCE_DIMENSION
        ? "low-res"
        : "ok";

  return {
    width: roundedWidth,
    height: roundedHeight,
    minDim,
    status,
  };
}
