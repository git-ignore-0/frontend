import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement as h } from "react";
import { dialogs, model, parts, screen, trackerText } from "./helpers/public-screens.mjs";

const copy = trackerText.trackerCopy("en");
const { TrackerDialogs } = dialogs;

function farm(id, thumb = "first") {
  const images = ["one", "two", "three"].map((name) => ({
    id: name,
    url: `https://example.test/${id}/${name}`,
    alt: `${id}-${name}`,
    width: 800,
    height: 600,
    variants: [{ width: 120, height: 90, url: `https://example.test/${id}/${name}/${thumb}` }],
  }));
  return model.farmView({
    id,
    name: id,
    location: "",
    description: "",
    signup_count: 10,
    one_month_signup_count: 0,
    sort_order: 1,
    image: images[0],
    images,
  });
}

function setup(t) {
  const { find, click, render } = screen(t, true);
  const opener = document.querySelector("button");
  const thumbs = () => [...document.querySelectorAll(".farmer-gallery__thumb")];
  const fail = (image) =>
    act(() => {
      image.dispatchEvent(new window.Event("error"));
    });
  const card = (farm, onRender) => render(h(parts.FarmMedia, { farm }), onRender);
  const onClose = t.mock.fn();
  const details = (farm, onRender) =>
    render(h(TrackerDialogs, { copy, farm, opener, onClose }), onRender);
  return { card, details, find, thumbs, click, fail, opener, onClose };
}

test("an avatar retries a changed thumbnail even when its ID and original URL stay the same", async (t) => {
  const { card, find, fail } = setup(t);
  await card(farm("a"));
  await fail(find("img"));
  await card(farm("a"));
  assert.equal(find("img"), null);
  assert.ok(find(".tracker-avatar-fallback"));
  await card(farm("a", "updated"));
  assert.equal(find("img")?.src, "https://example.test/a/one/updated");
});

test("a broken avatar cannot hide a replacement for even one DOM update", async (t) => {
  const { card, find, fail } = setup(t);
  await card(farm("a"));
  await fail(find("img"));
  const updates = [];
  await card(farm("b"), () => updates.push(find("img")?.alt));
  assert.deepEqual(updates, ["b-one"]);
  await card({ ...farm("b"), image: null });
  assert.equal(find("img"), null);
  assert.ok(find(".tracker-avatar-fallback"));
});

test("switching farms never publishes the previous photo selection or failure list", async (t) => {
  const { details, find, thumbs, click, fail } = setup(t);
  await details(farm("a"));
  await fail(thumbs()[0].querySelector("img"));
  await click(thumbs()[1]);
  await details(farm("a"));
  assert.equal(thumbs().length, 2);
  assert.equal(find(".image-lightbox img").alt, "a-three");
  // A final DOM assertion alone misses the stale lightbox removed by a later effect.
  const updates = [];
  await details(farm("b"), () => updates.push([thumbs().length, find(".image-lightbox img")?.alt]));
  assert.deepEqual(updates, [[3, undefined]]);
  assert.ok(find(".farmer-dialog").open);
  assert.equal(find(".image-lightbox").open, false);
});

for (const [index, alt, next] of [
  [1, "a-two", "a-three"],
  [2, "a-three", "a-two"],
]) {
  test(`a late error on an earlier thumbnail keeps ${alt} open and updates navigation`, async (t) => {
    const { details, find, thumbs, click, fail } = setup(t);
    await details(farm("a"));
    const button = thumbs()[index];
    await click(button);
    assert.equal(find(".image-lightbox img").alt, alt);
    await fail(thumbs()[0].querySelector("img"));
    assert.ok(find(".image-lightbox").open);
    assert.equal(find(".image-lightbox img").alt, alt);
    assert.equal(find(".image-lightbox__meta").textContent, `a · ${index} / 2`);
    await click(find(".image-lightbox__nav--next"));
    assert.equal(find(".image-lightbox img").alt, next);
    await click(find(".image-lightbox__close"));
    assert.ok(document.activeElement === button);
  });
}

test("a failed selected thumbnail closes only the viewer and restores focus inside details", async (t) => {
  const { details, find, thumbs, click, fail, onClose } = setup(t);
  await details(farm("a"));
  await click(thumbs()[1]);
  await fail(thumbs()[1].querySelector("img"));
  assert.equal(find(".image-lightbox").open, false);
  assert.ok(find(".farmer-dialog").open);
  assert.ok(document.activeElement.matches(".farmer-dialog__close"));
  assert.equal(onClose.mock.callCount(), 0);
  await click(thumbs()[1]);
  assert.equal(find(".image-lightbox img").alt, "a-three");
});

test("lightbox errors drop the failed image only until the same farm reopens", async (t) => {
  const { details, find, thumbs, click, fail, onClose } = setup(t);
  await details(farm("a"));
  await click(thumbs()[1]);
  await fail(find(".image-lightbox img"));
  assert.equal(find(".image-lightbox").open, false);
  assert.ok(document.activeElement.matches(".farmer-dialog__close"));
  assert.ok(find(".farmer-dialog").open);
  assert.equal(thumbs().length, 2);
  assert.equal(onClose.mock.callCount(), 0);
  await click(find(".farmer-dialog"));
  assert.equal(onClose.mock.callCount(), 1);
  await details(null);
  await details(farm("a"));
  assert.equal(thumbs().length, 3);
  assert.equal(find(".image-lightbox").open, false);
});

test("arrows wrap and cancel restores focus to each dialog's own opener", async (t) => {
  const { details, find, thumbs, click, opener, onClose } = setup(t);
  await details(farm("a"));
  const first = thumbs()[0];
  await click(first);
  const viewer = find(".image-lightbox");
  assert.ok(viewer.open);
  for (const [key, alt] of [
    ["ArrowLeft", "a-three"],
    ["ArrowRight", "a-one"],
  ]) {
    await act(() => {
      viewer.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true }));
    });
    assert.equal(find(".image-lightbox img").alt, alt);
  }
  const cancel = (dialog) =>
    act(() => {
      dialog.dispatchEvent(new window.Event("cancel", { cancelable: true }));
    });
  await cancel(viewer);
  assert.equal(viewer.open, false);
  assert.ok(document.activeElement === first);
  assert.equal(onClose.mock.callCount(), 0);
  await cancel(find(".farmer-dialog"));
  assert.equal(onClose.mock.callCount(), 1);
  assert.ok(document.activeElement === opener);
});
