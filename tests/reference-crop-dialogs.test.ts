import assert from "node:assert/strict";
import test, { afterEach, beforeEach } from "node:test";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import FaceCropDialog from "../src/components/studio/FaceCropDialog";
import BulkAddPeopleDialog from "../src/components/studio/BulkAddPeopleDialog";

let dom: JSDOM;
let originalCreateObjectURL: typeof URL.createObjectURL;
let originalRevokeObjectURL: typeof URL.revokeObjectURL;
let originalResizeObserver: typeof globalThis.ResizeObserver;
let originalImage: typeof globalThis.Image;

let objectUrlCounter = 0;
let revokedUrls: string[] = [];
let probeDimensionsByUrl = new Map<string, { width: number; height: number }>();

type CanvasRecord = {
  width: number;
  height: number;
  fillRectCalls: number;
  drawImageCalls: unknown[][];
  toBlobTypes: (string | undefined)[];
};

let canvasRecord: CanvasRecord;

function setImgDimensions(img: HTMLImageElement, width: number, height: number) {
  Object.defineProperty(img, "naturalWidth", { configurable: true, value: width });
  Object.defineProperty(img, "naturalHeight", { configurable: true, value: height });
}

beforeEach(() => {
  dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
  objectUrlCounter = 0;
  revokedUrls = [];
  probeDimensionsByUrl = new Map();
  canvasRecord = {
    width: 0,
    height: 0,
    fillRectCalls: 0,
    drawImageCalls: [],
    toBlobTypes: [],
  };

  originalCreateObjectURL = URL.createObjectURL;
  originalRevokeObjectURL = URL.revokeObjectURL;
  originalResizeObserver = globalThis.ResizeObserver;
  originalImage = globalThis.Image;

  class MockResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  class MockImage {
    naturalWidth = 0;
    naturalHeight = 0;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    private _src = "";

    get src() {
      return this._src;
    }

    set src(value: string) {
      this._src = value;
      const dims = probeDimensionsByUrl.get(value);
      queueMicrotask(() => {
        if (dims) {
          this.naturalWidth = dims.width;
          this.naturalHeight = dims.height;
          this.onload?.();
        } else {
          this.onerror?.();
        }
      });
    }
  }

  for (const [name, value] of Object.entries({
    window: dom.window,
    document: dom.window.document,
    navigator: dom.window.navigator,
    HTMLElement: dom.window.HTMLElement,
    Node: dom.window.Node,
    ResizeObserver: MockResizeObserver,
    Image: MockImage,
  })) {
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }

  URL.createObjectURL = (obj: Blob | MediaSource) => {
    objectUrlCounter += 1;
    const name = obj instanceof File ? obj.name : "blob";
    const url = `blob:mock/${objectUrlCounter}/${name}`;
    if (name.includes("tiny")) {
      probeDimensionsByUrl.set(url, { width: 200, height: 200 });
    } else if (name.includes("lowres")) {
      probeDimensionsByUrl.set(url, { width: 400, height: 500 });
    } else {
      probeDimensionsByUrl.set(url, { width: 1200, height: 1500 });
    }
    return url;
  };

  URL.revokeObjectURL = (url: string) => {
    revokedUrls.push(url);
  };

  Object.defineProperty(dom.window.HTMLCanvasElement.prototype, "getContext", {
    configurable: true,
    value(this: HTMLCanvasElement, contextId: string) {
      if (contextId !== "2d") return null;
      canvasRecord.width = this.width;
      canvasRecord.height = this.height;
      return {
        fillStyle: "",
        fillRect: () => {
          canvasRecord.fillRectCalls += 1;
        },
        drawImage: (...args: unknown[]) => {
          canvasRecord.drawImageCalls.push(args);
        },
      };
    },
  });

  Object.defineProperty(dom.window.HTMLCanvasElement.prototype, "toBlob", {
    configurable: true,
    value(callback: BlobCallback, type?: string) {
      canvasRecord.toBlobTypes.push(type);
      callback(new Blob(["mock-png-bytes"], { type: type ?? "image/png" }));
    },
  });
});

afterEach(() => {
  cleanup();
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
  Object.defineProperty(globalThis, "ResizeObserver", {
    configurable: true,
    writable: true,
    value: originalResizeObserver,
  });
  Object.defineProperty(globalThis, "Image", {
    configurable: true,
    writable: true,
    value: originalImage,
  });
  dom.window.close();
});

test("FaceCropDialog enforces MIN_ZOOM=1.0, renders head-and-shoulders guide, promotes Use crop to primary CTA, and uses Close dialog aria-label", () => {
  const file = new File(["portrait"], "alice.jpg", { type: "image/jpeg" });
  const view = render(
    createElement(FaceCropDialog, {
      file,
      open: true,
      onCancel: () => {},
      onUseOriginal: () => {},
      onCrop: () => {},
    }),
  );

  const slider = view.getByLabelText("Zoom") as HTMLInputElement;
  assert.equal(slider.min, "1");
  assert.notEqual(slider.min, "0.82");

  const guide = view.getByTestId("head-shoulders-guide");
  assert.ok(guide);
  assert.equal(guide.getAttribute("aria-hidden"), "true");

  assert.ok(
    view.getByText("Center the face clearly in the frame — tight close-ups are great as-is."),
  );

  const useCropButton = view.getByRole("button", { name: "Use crop" });
  assert.ok(useCropButton.className.includes("btn-coral"));

  const closeButton = view.getByRole("button", { name: "Close dialog" });
  assert.ok(closeButton);
});

test("FaceCropDialog shows low-res role='status' warning for 400x500 and blocks Use crop + Use full photo with role='alert' for 200x200", () => {
  const lowResFile = new File(["lowres"], "lowres.jpg", { type: "image/jpeg" });
  const view = render(
    createElement(FaceCropDialog, {
      file: lowResFile,
      open: true,
      onCancel: () => {},
      onUseOriginal: () => {},
      onCrop: () => {},
    }),
  );

  const img = view.getByAltText("Selected reference") as HTMLImageElement;
  setImgDimensions(img, 400, 500);
  fireEvent.load(img);

  const statusBanner = view.getByRole("status");
  assert.match(statusBanner.textContent ?? "", /This crop is low resolution/);
  assert.equal(
    (view.getByRole("button", { name: "Use crop" }) as HTMLButtonElement).disabled,
    false,
  );
  assert.equal(
    (view.getByRole("button", { name: "Use full photo" }) as HTMLButtonElement).disabled,
    false,
  );

  const tinyFile = new File(["tiny"], "tiny.jpg", { type: "image/jpeg" });
  view.rerender(
    createElement(FaceCropDialog, {
      file: tinyFile,
      open: true,
      onCancel: () => {},
      onUseOriginal: () => {},
      onCrop: () => {},
    }),
  );

  const tinyImg = view.getByAltText("Selected reference") as HTMLImageElement;
  setImgDimensions(tinyImg, 200, 200);
  fireEvent.load(tinyImg);

  const alertBanner = view.getByRole("alert");
  assert.match(
    alertBanner.textContent ?? "",
    /Photo is too small \(minimum 256×256px\)\. Zoom out or choose a higher-resolution photo\./,
  );
  assert.equal(
    (view.getByRole("button", { name: "Use crop" }) as HTMLButtonElement).disabled,
    true,
  );
  assert.equal(
    (view.getByRole("button", { name: "Use full photo" }) as HTMLButtonElement).disabled,
    true,
  );
});

test("FaceCropDialog exports lossless PNG onto a 1024x1280 canvas without calling fillRect", () => {
  const file = new File(["portrait"], "alice.jpg", { type: "image/jpeg" });
  let croppedFile: File | null = null;

  const view = render(
    createElement(FaceCropDialog, {
      file,
      open: true,
      onCancel: () => {},
      onUseOriginal: () => {},
      onCrop: (next) => {
        croppedFile = next;
      },
    }),
  );

  const img = view.getByAltText("Selected reference") as HTMLImageElement;
  setImgDimensions(img, 1200, 1500);
  fireEvent.load(img);

  fireEvent.click(view.getByRole("button", { name: "Use crop" }));

  assert.equal(canvasRecord.width, 1024);
  assert.equal(canvasRecord.height, 1280);
  assert.equal(canvasRecord.fillRectCalls, 0);
  assert.equal(canvasRecord.drawImageCalls.length, 1);
  assert.deepEqual(canvasRecord.toBlobTypes, ["image/png"]);
  assert.ok(croppedFile !== null);
  assert.equal((croppedFile as File).type, "image/png");
  assert.equal((croppedFile as File).name, "alice-reference-crop.png");
});

test("BulkAddPeopleDialog enforces Guided Framing Gate and auto-advances through FaceCropDialog before showing Add people", async () => {
  const view = render(createElement(BulkAddPeopleDialog, { isAuthenticated: true }));

  fireEvent.click(view.getByRole("button", { name: "Add multiple" }));

  const closeButton = view.getByRole("button", { name: "Close dialog" });
  assert.ok(closeButton);

  const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
  assert.ok(fileInput);

  const alice = new File(["alice"], "alice.jpg", { type: "image/jpeg" });
  const bob = new File(["bob"], "bob.jpg", { type: "image/jpeg" });
  fireEvent.change(fileInput, { target: { files: [alice, bob] } });

  await waitFor(() => {
    assert.equal(view.getAllByText("Needs framing").length, 2);
  });

  assert.equal(view.queryByRole("button", { name: "Add people" }), null);
  const frameNextButton = view.getByRole("button", { name: "Frame next photo" });
  fireEvent.click(frameNextButton);

  // FaceCropDialog opens for the first photo with allowUseOriginal=false
  assert.ok(view.getByText("Adjust photo"));
  assert.equal(view.queryByRole("button", { name: "Use full photo" }), null);

  const firstCropImg = view.getByAltText("Selected reference") as HTMLImageElement;
  setImgDimensions(firstCropImg, 1200, 1500);
  fireEvent.load(firstCropImg);
  fireEvent.click(view.getByRole("button", { name: "Use crop" }));

  // Auto-advances to the second photo in FaceCropDialog
  await waitFor(() => {
    assert.equal(view.getAllByText("Framed").length, 1);
    assert.equal(view.getAllByText("Needs framing").length, 1);
    assert.ok(view.getByText("Adjust photo"));
  });

  const secondCropImg = view.getByAltText("Selected reference") as HTMLImageElement;
  setImgDimensions(secondCropImg, 1200, 1500);
  fireEvent.load(secondCropImg);
  fireEvent.click(view.getByRole("button", { name: "Use crop" }));

  // Both framed, crop dialog closes, and primary CTA switches to "Add people"
  await waitFor(() => {
    assert.equal(view.getAllByText("Framed").length, 2);
    assert.equal(view.queryByRole("button", { name: "Frame next photo" }), null);
    const addPeopleButton = view.getByRole("button", { name: "Add people" }) as HTMLButtonElement;
    assert.equal(addPeopleButton.disabled, false);
  });

  assert.ok(revokedUrls.length >= 2);
});

test("BulkAddPeopleDialog flags <256px photos as Too small and blocks Add people until removed", async () => {
  const view = render(createElement(BulkAddPeopleDialog, { isAuthenticated: true }));
  fireEvent.click(view.getByRole("button", { name: "Add multiple" }));

  const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
  const tiny = new File(["tiny"], "tiny-avatar.jpg", { type: "image/jpeg" });
  fireEvent.change(fileInput, { target: { files: [tiny] } });

  await waitFor(() => {
    assert.ok(view.getByText("Too small"));
    const alert = view.getByRole("alert");
    assert.equal(
      alert.textContent,
      "Photo is smaller than 256×256px. Remove it and pick a higher-resolution photo.",
    );
  });

  const addPeopleButton = view.getByRole("button", { name: "Add people" }) as HTMLButtonElement;
  assert.equal(addPeopleButton.disabled, true);

  fireEvent.click(view.getByRole("button", { name: "Remove" }));
  await waitFor(() => {
    assert.equal(view.queryByText("Too small"), null);
  });
});
