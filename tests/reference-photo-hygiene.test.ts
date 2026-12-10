import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import {
  MIN_CROP_ZOOM,
  MIN_REFERENCE_DIMENSION,
  RECOMMENDED_REFERENCE_DIMENSION,
  SERVER_TOO_SMALL_ERROR,
  assessReferenceResolution,
  clampCropPan,
  computeCropMetrics,
  computeCropSourceRect,
} from "../src/lib/reference-crop";
import { ReferenceImageValidationError, normalizeReferencePhotoBuffer } from "../src/lib/storage";

test("computeCropMetrics clamps zoom below MIN_CROP_ZOOM and guarantees cover-fit", () => {
  const stageSize = { width: 320, height: 400 };
  const inputs = [
    { label: "landscape", size: { width: 1600, height: 900 } },
    { label: "portrait", size: { width: 900, height: 1600 } },
    { label: "square", size: { width: 1000, height: 1000 } },
  ];

  for (const { label, size } of inputs) {
    const metrics = computeCropMetrics(size, stageSize, 0.4);
    assert.equal(metrics.effectiveZoom, MIN_CROP_ZOOM, `${label} clamps zoom to MIN_CROP_ZOOM`);
    assert.ok(
      metrics.width >= stageSize.width - 1e-9,
      `${label} width covers stage (${metrics.width} >= ${stageSize.width})`,
    );
    assert.ok(
      metrics.height >= stageSize.height - 1e-9,
      `${label} height covers stage (${metrics.height} >= ${stageSize.height})`,
    );
  }
});

test("computeCropSourceRect yields zero letterbox offset and accurate source crop dimensions", () => {
  const stageSize = { width: 320, height: 400 };
  const imageSize = { width: 1600, height: 1000 };
  const metrics = computeCropMetrics(imageSize, stageSize, 1.0);

  for (const rawPan of [
    { x: 0, y: 0 },
    { x: 9999, y: 9999 },
    { x: -9999, y: -9999 },
  ]) {
    const rect = computeCropSourceRect(imageSize, stageSize, metrics, rawPan);
    const visibleStageX = Math.max(0, rect.imageX);
    const visibleStageY = Math.max(0, rect.imageY);

    assert.equal(visibleStageX, 0, "no left letterbox bar");
    assert.equal(visibleStageY, 0, "no top letterbox bar");
    assert.ok(rect.imageX + metrics.width >= stageSize.width - 1e-9, "no right letterbox bar");
    assert.ok(rect.imageY + metrics.height >= stageSize.height - 1e-9, "no bottom letterbox bar");
    assert.ok(
      Math.abs(rect.sourceWidth - 800) < 1e-6,
      `expected 800px sourceWidth, got ${rect.sourceWidth}`,
    );
    assert.ok(
      Math.abs(rect.sourceHeight - 1000) < 1e-6,
      `expected 1000px sourceHeight, got ${rect.sourceHeight}`,
    );
  }
});

test("assessReferenceResolution classifies too-small (<256), low-res (256..511), and ok (>=512)", () => {
  assert.equal(MIN_REFERENCE_DIMENSION, 256);
  assert.equal(RECOMMENDED_REFERENCE_DIMENSION, 512);

  const tooSmall = assessReferenceResolution(255, 800);
  assert.equal(tooSmall.status, "too-small");
  assert.equal(tooSmall.minDim, 255);

  const lowResLower = assessReferenceResolution(256, 800);
  assert.equal(lowResLower.status, "low-res");
  assert.equal(lowResLower.minDim, 256);

  const lowResUpper = assessReferenceResolution(511, 511);
  assert.equal(lowResUpper.status, "low-res");
  assert.equal(lowResUpper.minDim, 511);

  const ok = assessReferenceResolution(512, 640);
  assert.equal(ok.status, "ok");
  assert.equal(ok.minDim, 512);
});

test("normalizeReferencePhotoBuffer bakes EXIF orientation 6, converts Display P3 to sRGB, strips metadata, and rejects <256px", async () => {
  const orientedInput = await sharp({
    create: { width: 768, height: 512, channels: 3, background: { r: 220, g: 140, b: 100 } },
  })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();

  const orientedResult = await normalizeReferencePhotoBuffer(orientedInput);
  assert.equal(orientedResult.width, 512);
  assert.equal(orientedResult.height, 768);
  const orientedMeta = await sharp(orientedResult.data).metadata();
  assert.equal(orientedMeta.format, "jpeg");
  assert.equal(orientedMeta.width, 512);
  assert.equal(orientedMeta.height, 768);
  assert.equal(orientedMeta.orientation, undefined);
  assert.equal(orientedMeta.exif, undefined);
  assert.equal(orientedMeta.icc, undefined);
  assert.equal(orientedMeta.space, "srgb");

  const p3Input = await sharp({
    create: { width: 512, height: 640, channels: 3, background: { r: 240, g: 120, b: 90 } },
  })
    .withIccProfile("p3")
    .png()
    .toBuffer();
  const p3InputMeta = await sharp(p3Input).metadata();
  assert.ok(
    p3InputMeta.icc && p3InputMeta.icc.length > 0,
    "fixture carries Display P3 ICC profile",
  );

  const p3Result = await normalizeReferencePhotoBuffer(p3Input);
  const p3Meta = await sharp(p3Result.data).metadata();
  assert.equal(p3Meta.format, "jpeg");
  assert.equal(p3Meta.space, "srgb");
  assert.equal(p3Meta.icc, undefined);
  assert.equal(p3Meta.exif, undefined);
  assert.equal(p3Result.width, 512);
  assert.equal(p3Result.height, 640);

  const tinyInput = await sharp({
    create: { width: 200, height: 200, channels: 3, background: "#cc8866" },
  })
    .png()
    .toBuffer();

  await assert.rejects(
    normalizeReferencePhotoBuffer(tinyInput),
    (err: unknown) =>
      err instanceof ReferenceImageValidationError &&
      err.statusCode === 400 &&
      err.message === SERVER_TOO_SMALL_ERROR,
  );
});

// Keep clampCropPan referenced in tracer sanity check
test("clampCropPan centers cleanly at zoom 1.0 on exact 4:5 image", () => {
  const stageSize = { width: 320, height: 400 };
  const imageSize = { width: 1024, height: 1280 };
  const metrics = computeCropMetrics(imageSize, stageSize, 1.0);
  const clamped = clampCropPan({ x: 50, y: -50 }, metrics, stageSize);
  assert.equal(clamped.x, 0);
  assert.equal(clamped.y, 0);
});

test("normalizeReferencePhotoBuffer rejects corrupt or non-image bytes with ReferenceImageValidationError", async () => {
  await assert.rejects(
    normalizeReferencePhotoBuffer(Buffer.from("not-an-image")),
    (err: unknown) => err instanceof ReferenceImageValidationError && err.statusCode === 400,
  );
});

test("normalizeReferencePhotoBuffer rejects unsupported image formats such as GIF", async () => {
  const gifInput = await sharp({
    create: { width: 512, height: 512, channels: 3, background: "#cc8866" },
  })
    .gif()
    .toBuffer();

  await assert.rejects(
    normalizeReferencePhotoBuffer(gifInput),
    (err: unknown) =>
      err instanceof ReferenceImageValidationError &&
      err.statusCode === 400 &&
      /Unsupported image format: gif/i.test(err.message),
  );
});

test("normalizeReferencePhotoBuffer enforces 256px boundary on both axes and oriented dimensions", async () => {
  const narrow = await sharp({
    create: { width: 255, height: 600, channels: 3, background: "#cc8866" },
  })
    .png()
    .toBuffer();
  await assert.rejects(
    normalizeReferencePhotoBuffer(narrow),
    (err: unknown) =>
      err instanceof ReferenceImageValidationError && err.message === SERVER_TOO_SMALL_ERROR,
  );

  const short = await sharp({
    create: { width: 600, height: 255, channels: 3, background: "#cc8866" },
  })
    .png()
    .toBuffer();
  await assert.rejects(
    normalizeReferencePhotoBuffer(short),
    (err: unknown) =>
      err instanceof ReferenceImageValidationError && err.message === SERVER_TOO_SMALL_ERROR,
  );

  const orientedShort = await sharp({
    create: { width: 600, height: 255, channels: 3, background: "#cc8866" },
  })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  await assert.rejects(
    normalizeReferencePhotoBuffer(orientedShort),
    (err: unknown) =>
      err instanceof ReferenceImageValidationError && err.message === SERVER_TOO_SMALL_ERROR,
  );

  const exactMin = await sharp({
    create: { width: 256, height: 256, channels: 3, background: "#cc8866" },
  })
    .png()
    .toBuffer();
  const result = await normalizeReferencePhotoBuffer(exactMin);
  assert.equal(result.width, 256);
  assert.equal(result.height, 256);
  const meta = await sharp(result.data).metadata();
  assert.equal(meta.format, "jpeg");
  assert.equal(meta.space, "srgb");
  assert.equal(meta.width, 256);
  assert.equal(meta.height, 256);
});

test("normalizeReferencePhotoBuffer downscales 3000x2400 PNG to 2048x1638 sRGB JPEG with no EXIF/ICC", async () => {
  const largeInput = await sharp({
    create: { width: 3000, height: 2400, channels: 3, background: { r: 210, g: 150, b: 120 } },
  })
    .withIccProfile("p3")
    .png()
    .toBuffer();

  const result = await normalizeReferencePhotoBuffer(largeInput);
  assert.equal(result.width, 2048);
  assert.equal(result.height, 1638);
  const meta = await sharp(result.data).metadata();
  assert.equal(meta.format, "jpeg");
  assert.equal(meta.space, "srgb");
  assert.equal(meta.exif, undefined);
  assert.equal(meta.icc, undefined);
});

test("computeCropMetrics and clampCropPan maintain letterbox-free invariant across extreme aspect ratios", () => {
  const stageSize = { width: 320, height: 400 };
  const extremeSizes = [
    { label: "3:1 panorama", width: 3000, height: 1000 },
    { label: "1:3 tall strip", width: 1000, height: 3000 },
    { label: "exact 4:5", width: 1024, height: 1280 },
  ];
  const attemptedZooms = [0.5, 0.75, 1.0, 1.5, 3.0, 5.0];
  const attemptedPans = [
    { x: 0, y: 0 },
    { x: 5000, y: 5000 },
    { x: -5000, y: -5000 },
    { x: 5000, y: -5000 },
    { x: -5000, y: 5000 },
  ];

  for (const imageSize of extremeSizes) {
    for (const zoom of attemptedZooms) {
      const metrics = computeCropMetrics(imageSize, stageSize, zoom);
      assert.ok(metrics.effectiveZoom >= MIN_CROP_ZOOM);
      assert.ok(metrics.width >= stageSize.width - 1e-9);
      assert.ok(metrics.height >= stageSize.height - 1e-9);

      for (const pan of attemptedPans) {
        const clamped = clampCropPan(pan, metrics, stageSize);
        const imageX = metrics.baseX + clamped.x;
        const imageY = metrics.baseY + clamped.y;
        assert.ok(
          imageX <= 1e-9,
          `${imageSize.label} zoom=${zoom} left edge receded inside stage (${imageX})`,
        );
        assert.ok(
          imageY <= 1e-9,
          `${imageSize.label} zoom=${zoom} top edge receded inside stage (${imageY})`,
        );
        assert.ok(
          imageX + metrics.width >= stageSize.width - 1e-9,
          `${imageSize.label} zoom=${zoom} right edge receded inside stage`,
        );
        assert.ok(
          imageY + metrics.height >= stageSize.height - 1e-9,
          `${imageSize.label} zoom=${zoom} bottom edge receded inside stage`,
        );
      }
    }
  }
});
