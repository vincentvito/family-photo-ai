import assert from "node:assert/strict";
import test, { afterEach, before, beforeEach } from "node:test";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import type { RosterPerson } from "../src/lib/roster-queries";
import type * as TestingLibrary from "@testing-library/react";
import type AddPersonDialogType from "../src/components/studio/AddPersonDialog";
import type EditPersonDialogType from "../src/components/studio/EditPersonDialog";
import type PersonCardType from "../src/components/studio/PersonCard";
import type BulkAddPeopleDialogType from "../src/components/studio/BulkAddPeopleDialog";

let cleanup: typeof TestingLibrary.cleanup;
let fireEvent: typeof TestingLibrary.fireEvent;
let render: typeof TestingLibrary.render;
let waitFor: typeof TestingLibrary.waitFor;
let AddPersonDialog: typeof AddPersonDialogType;
let EditPersonDialog: typeof EditPersonDialogType;
let PersonCard: typeof PersonCardType;
let BulkAddPeopleDialog: typeof BulkAddPeopleDialogType;

before(async () => {
  // Ensure window/document exist before react-dom initializes its input-event
  // feature detection; otherwise React falls back to the legacy IE attachEvent
  // polyfill and breaks fireEvent.change on text inputs in jsdom.
  const bootstrapDom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost",
  });
  for (const [name, value] of Object.entries({
    window: bootstrapDom.window,
    document: bootstrapDom.window.document,
    navigator: bootstrapDom.window.navigator,
    HTMLElement: bootstrapDom.window.HTMLElement,
    Node: bootstrapDom.window.Node,
  })) {
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }

  const rtl = await import("@testing-library/react");
  cleanup = rtl.cleanup;
  fireEvent = rtl.fireEvent;
  render = rtl.render;
  waitFor = rtl.waitFor;
  AddPersonDialog = (await import("../src/components/studio/AddPersonDialog")).default;
  EditPersonDialog = (await import("../src/components/studio/EditPersonDialog")).default;
  PersonCard = (await import("../src/components/studio/PersonCard")).default;
  BulkAddPeopleDialog = (await import("../src/components/studio/BulkAddPeopleDialog")).default;
});

let dom: JSDOM;
let originalFetch: typeof globalThis.fetch;
let originalCreateObjectURL: typeof URL.createObjectURL;
let originalRevokeObjectURL: typeof URL.revokeObjectURL;
let originalResizeObserver: typeof globalThis.ResizeObserver;
let originalImage: typeof globalThis.Image;
let objectUrlCounter = 0;

function makePerson(overrides: Partial<RosterPerson> = {}): RosterPerson {
  return {
    id: "person-1",
    userId: "user-1",
    name: "Elena",
    role: "adult",
    notes: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

beforeEach(() => {
  dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
  objectUrlCounter = 0;

  originalFetch = globalThis.fetch;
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
    naturalWidth = 1200;
    naturalHeight = 1500;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    private _src = "";

    get src() {
      return this._src;
    }

    set src(value: string) {
      this._src = value;
      queueMicrotask(() => {
        this.onload?.();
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
    return `blob:mock/${objectUrlCounter}/${name}`;
  };
  URL.revokeObjectURL = () => {};

  Object.defineProperty(dom.window.HTMLCanvasElement.prototype, "getContext", {
    configurable: true,
    value(contextId: string) {
      if (contextId !== "2d") return null;
      return {
        fillStyle: "",
        fillRect: () => {},
        drawImage: () => {},
      };
    },
  });

  Object.defineProperty(dom.window.HTMLCanvasElement.prototype, "toBlob", {
    configurable: true,
    value(callback: BlobCallback, type?: string) {
      callback(new Blob(["mock-png-bytes"], { type: type ?? "image/png" }));
    },
  });
});

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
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

test("AddPersonDialog supports role-adaptive notes, non-destructive role switching, live counter, Enter submit, and error retention", async () => {
  const requests: Array<{ url: string; method: string; body: Record<string, unknown> }> = [];
  let shouldFailNext = true;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    requests.push({ url, method: init?.method ?? "GET", body });

    if (shouldFailNext) {
      shouldFailNext = false;
      return new Response(JSON.stringify({ error: "Could not save. Please try again." }), {
        status: 500,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ person: { id: "new-person-1" } }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;

  const view = render(createElement(AddPersonDialog, {}));
  fireEvent.click(view.getByRole("button", { name: "Add a person" }));

  // Default adult copy
  const notesInput = view.getByLabelText(/Age & distinctive features/i) as HTMLInputElement;
  assert.equal(notesInput.placeholder, "e.g. mid-30s, round glasses, short beard");
  assert.ok(view.getByText("Helps keep age and key details consistent in group photos."));

  // Type notes and switch role -> value preserved, copy adapts
  fireEvent.change(notesInput, { target: { value: "curly brown hair" } });
  assert.ok(view.getByText("16/120"));

  fireEvent.click(view.getByRole("button", { name: "child" }));
  assert.equal(notesInput.value, "curly brown hair");
  assert.equal(notesInput.placeholder, "e.g. 2-year-old toddler, curly brown hair");
  assert.ok(view.getByText("Helps preserve exact age and size so kids aren't aged up."));

  fireEvent.click(view.getByRole("button", { name: "pet" }));
  assert.equal(notesInput.value, "curly brown hair");
  const petNotesInput = view.getByLabelText(/Species & breed/i) as HTMLInputElement;
  assert.equal(petNotesInput.placeholder, "e.g. golden retriever, white chest patch");
  assert.ok(view.getByText("Helps keep breed, coat color, and size accurate."));

  // Counter switches to coral-deep at >= 110 chars
  const longNote = "a".repeat(115);
  fireEvent.change(petNotesInput, { target: { value: longNote } });
  const counter = view.getByText("115/120");
  assert.ok(counter.className.includes("var(--color-coral-deep)"));

  // Fill name and trigger server error via Enter in notes input -> alert shown, notes retained
  const nameInput = view.getByPlaceholderText("e.g. Elena") as HTMLInputElement;
  fireEvent.change(nameInput, { target: { value: "Mochi" } });
  fireEvent.keyDown(petNotesInput, { key: "Enter" });

  await waitFor(() => {
    const alert = view.getByRole("alert");
    assert.equal(alert.textContent, "Could not save. Please try again.");
  });
  assert.equal(petNotesInput.value, longNote);

  // Retry succeeds and sends exact payload
  fireEvent.change(petNotesInput, { target: { value: "golden retriever" } });
  fireEvent.click(view.getByRole("button", { name: "Add to My Family" }));

  await waitFor(() => {
    assert.equal(requests.length, 2);
  });
  assert.deepEqual(requests[1]?.body, {
    name: "Mochi",
    role: "pet",
    notes: "golden retriever",
  });

  // Re-open dialog and submit with empty notes -> sends notes: null
  fireEvent.click(view.getByRole("button", { name: "Add a person" }));
  fireEvent.change(view.getByPlaceholderText("e.g. Elena"), { target: { value: "Alex" } });
  fireEvent.click(view.getByRole("button", { name: "Add to My Family" }));

  await waitFor(() => {
    assert.equal(requests.length, 3);
  });
  assert.deepEqual(requests[2]?.body, {
    name: "Alex",
    role: "adult",
    notes: null,
  });
});

test("EditPersonDialog initializes from person.notes, retains notes on error, and clears notes to null on save", async () => {
  const requests: Array<{ url: string; method: string; body: Record<string, unknown> }> = [];
  let shouldFailNext = true;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    requests.push({ url, method: init?.method ?? "GET", body });

    if (shouldFailNext) {
      shouldFailNext = false;
      return new Response(JSON.stringify({}), {
        status: 500,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;

  let closed = false;
  const person = makePerson({
    id: "person-edit-1",
    name: "Maya",
    role: "child",
    notes: "2-year-old toddler, curly hair",
  });

  const view = render(
    createElement(EditPersonDialog, {
      person,
      open: true,
      onClose: () => {
        closed = true;
      },
    }),
  );

  const notesInput = view.getByLabelText(/Age & distinctive features/i) as HTMLInputElement;
  assert.equal(notesInput.value, "2-year-old toddler, curly hair");
  assert.ok(view.getByText("30/120"));

  // Server failure shows role="alert" with fallback copy and preserves typed value
  fireEvent.change(notesInput, { target: { value: "3-year-old, bangs" } });
  fireEvent.click(view.getByRole("button", { name: "Save changes" }));

  await waitFor(() => {
    const alert = view.getByRole("alert");
    assert.equal(alert.textContent, "Could not save changes. Please try again.");
  });
  assert.equal(notesInput.value, "3-year-old, bangs");
  assert.equal(closed, false);

  // Clearing notes and saving sends notes: null
  fireEvent.change(notesInput, { target: { value: "   " } });
  fireEvent.click(view.getByRole("button", { name: "Save changes" }));

  await waitFor(() => {
    assert.equal(requests.length, 2);
  });
  assert.equal(requests[1]?.url, "/api/roster/people/person-edit-1");
  assert.equal(requests[1]?.method, "PATCH");
  assert.deepEqual(requests[1]?.body, {
    name: "Maya",
    role: "child",
    notes: null,
  });
  assert.equal(closed, true);
});

test("PersonCard omits notes when null/empty and renders truncated title summary inside min-w-0 when populated", () => {
  const withoutNotes = render(
    createElement(PersonCard, {
      person: makePerson({ id: "p-empty", name: "Noah", role: "adult", notes: null }),
      photos: [],
      canPreviewPhotos: true,
    }),
  );
  assert.equal(withoutNotes.container.querySelector("p[title]"), null);
  withoutNotes.unmount();

  const longNote = "x".repeat(120);
  const withNotes = render(
    createElement(PersonCard, {
      person: makePerson({ id: "p-full", name: "Mochi", role: "pet", notes: longNote }),
      photos: [],
      canPreviewPhotos: true,
    }),
  );
  const noteEl = withNotes.getByTitle(longNote);
  assert.equal(noteEl.textContent, longNote);
  assert.ok(noteEl.className.includes("truncate"));
  assert.ok(noteEl.parentElement?.className.includes("min-w-0"));
});

test("BulkAddPeopleDialog supports independent optional notes per draft, role-adaptive placeholders, and POST payloads", async () => {
  const personPayloads: Array<Record<string, unknown>> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === "/api/roster/people") {
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      personPayloads.push(body);
      return new Response(
        JSON.stringify({ person: { id: `bulk-person-${personPayloads.length}` } }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url === "/api/roster/photos/presign") {
      return new Response(
        JSON.stringify({
          uploadUrl: "https://r2.example.test/upload",
          objectKey: "uploads/test/ref.png",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url === "https://r2.example.test/upload") {
      return new Response("", { status: 200 });
    }
    if (url === "/api/roster/photos/finalize") {
      return new Response(JSON.stringify({ photo: { id: "photo-1" } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as typeof fetch;

  const view = render(createElement(BulkAddPeopleDialog, { isAuthenticated: true }));
  fireEvent.click(view.getByRole("button", { name: "Add multiple" }));

  const fileInput = view.container.querySelector('input[type="file"]') as HTMLInputElement;
  const files = [
    new File(["a"], "elena.jpg", { type: "image/jpeg" }),
    new File(["b"], "mochi.jpg", { type: "image/jpeg" }),
  ];
  fireEvent.change(fileInput, { target: { files } });

  await waitFor(() => {
    assert.equal(view.getAllByPlaceholderText(/e\.g\./i).length, 2);
  });

  // Switch second draft to pet and enter breed notes; leave first draft notes empty
  const roleSelects = view.getAllByLabelText("Role") as HTMLSelectElement[];
  fireEvent.change(roleSelects[1], { target: { value: "pet" } });

  const petNotesInput = view.getByPlaceholderText("e.g. golden retriever") as HTMLInputElement;
  fireEvent.change(petNotesInput, { target: { value: "golden retriever" } });
  assert.ok(view.getByText("16/120"));

  // Switching role does not clear typed notes
  fireEvent.change(roleSelects[1], { target: { value: "child" } });
  assert.equal(petNotesInput.value, "golden retriever");
  assert.equal(petNotesInput.placeholder, "e.g. 2-year-old toddler");
  fireEvent.change(roleSelects[1], { target: { value: "pet" } });
  assert.equal(petNotesInput.value, "golden retriever");

  // Frame both photos via FaceCropDialog
  fireEvent.click(view.getByRole("button", { name: "Frame next photo" }));
  const firstImg = await waitFor(() => view.getByAltText("Selected reference") as HTMLImageElement);
  Object.defineProperty(firstImg, "naturalWidth", { configurable: true, value: 1200 });
  Object.defineProperty(firstImg, "naturalHeight", { configurable: true, value: 1500 });
  fireEvent.load(firstImg);
  fireEvent.click(view.getByRole("button", { name: "Use crop" }));

  const secondImg = await waitFor(
    () => view.getByAltText("Selected reference") as HTMLImageElement,
  );
  Object.defineProperty(secondImg, "naturalWidth", { configurable: true, value: 1200 });
  Object.defineProperty(secondImg, "naturalHeight", { configurable: true, value: 1500 });
  fireEvent.load(secondImg);
  fireEvent.click(view.getByRole("button", { name: "Use crop" }));

  await waitFor(() => {
    assert.ok(view.getByRole("button", { name: "Add people" }));
  });

  fireEvent.click(view.getByRole("button", { name: "Add people" }));

  await waitFor(() => {
    assert.equal(personPayloads.length, 2);
  });

  const byName = new Map(personPayloads.map((p) => [p.name, p]));
  assert.deepEqual(byName.get("Elena"), { name: "Elena", role: "adult", notes: null });
  assert.deepEqual(byName.get("Mochi"), { name: "Mochi", role: "pet", notes: "golden retriever" });
});
