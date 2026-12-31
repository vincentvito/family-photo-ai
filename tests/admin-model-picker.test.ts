import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import DefaultModelPicker from "../src/app/admin/DefaultModelPicker";

test("admin can select Flare, confirm high quality, and save the default", async (t) => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
  for (const [name, value] of Object.entries({
    window: dom.window,
    document: dom.window.document,
    navigator: dom.window.navigator,
    HTMLElement: dom.window.HTMLElement,
    Node: dom.window.Node,
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  const requests: unknown[] = [];
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(url, "/api/admin/default-model");
    assert.equal(init?.method, "POST");
    requests.push(JSON.parse(String(init?.body)));
    return Response.json({ ok: true });
  });
  try {
    const view = render(createElement(DefaultModelPicker, { initial: "gpt-image-2" }));
    fireEvent.click(view.getByRole("button", { name: /GPT Image 2.5 Flare/ }));
    const dialog = await view.findByRole("dialog");
    assert.match(dialog.textContent ?? "", /High quality/);
    assert.equal(requests.length, 0);
    fireEvent.click(view.getByRole("button", { name: "Change default" }));
    await waitFor(() => assert.ok(view.getByText("Saved.")));
    assert.deepEqual(requests, [{ modelId: "gpt-image-2.5-flare" }]);
    assert.match(view.getByRole("button", { name: /GPT Image 2.5 Flare/ }).className, /shadow-/);
    fireEvent.click(view.getByRole("button", { name: /FLUX 3 Image/ }));
    const fluxDialog = await view.findByRole("dialog");
    assert.match(fluxDialog.textContent ?? "", /2K resolution/);
    assert.equal(requests.length, 1);
    fireEvent.click(view.getByRole("button", { name: "Change default" }));
    await waitFor(() => assert.equal(requests.length, 2));
    assert.deepEqual(requests[1], { modelId: "flux-3-image" });
    await waitFor(() =>
      assert.equal(
        (view.getByRole("button", { name: /Nano Banana 3/ }) as HTMLButtonElement).disabled,
        false,
      ),
    );
    fireEvent.click(view.getByRole("button", { name: /Nano Banana 3/ }));
    const nano3Dialog = await view.findByRole("dialog");
    assert.match(nano3Dialog.textContent ?? "", /2K resolution/);
    assert.match(nano3Dialog.textContent ?? "", /\$0\.0336 \/ image/);
    fireEvent.click(view.getByRole("button", { name: "Change default" }));
    await waitFor(() => assert.equal(requests.length, 3));
    assert.deepEqual(requests[2], { modelId: "nano-banana-3" });
    const qwen = view.getByRole("button", { name: /Qwen Image 3/ }) as HTMLButtonElement;
    await waitFor(() => assert.equal(qwen.disabled, false));
    fireEvent.click(qwen);
    const qwenDialog = await view.findByRole("dialog");
    assert.match(qwenDialog.textContent ?? "", /2K resolution/);
    assert.equal(requests.length, 3);
    fireEvent.click(view.getByRole("button", { name: "Change default" }));
    await waitFor(() => assert.deepEqual(requests[3], { modelId: "qwen-image-3.5" }));
  } finally {
    cleanup();
    await new Promise((resolve) => setTimeout(resolve, 250));
    dom.window.close();
  }
});
