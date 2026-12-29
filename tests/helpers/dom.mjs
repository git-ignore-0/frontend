import { createRequire } from "node:module";

const { JSDOM } = createRequire(new URL("../../package.json", import.meta.url))("jsdom");

/**
 * Clicks `element`. jsdom cannot navigate or open tabs, so this returns whether the app cancelled
 * the click, then cancels it.
 */
export function click(window, element, init) {
  let prevented;
  window.addEventListener(
    "click",
    (event) => {
      prevented = event.defaultPrevented;
      event.preventDefault();
    },
    { once: true },
  );
  element.dispatchEvent(
    new window.MouseEvent("click", { bubbles: true, cancelable: true, ...init }),
  );
  return prevented;
}

/** The `body` of static markup (from `renderUi`), for DOM queries. */
export const parseHtml = (html) => new JSDOM(html).window.document.body;
