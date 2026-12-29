import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(file)=>readFileSync(new URL(`../${file}`,import.meta.url),"utf8");

test("Every legacy dialog shares focus trap, Escape, scroll lock and inert background",()=>{
  const hook=read("src/components/overlays/useOverlayDialog.ts");
  for(const token of ["activePanels","backgroundInert","element.inert=true","event.key===\"Escape\"","event.key===\"Tab\"","document.body.style.overflow"])
    assert.ok(hook.includes(token),token);
  assert.match(hook,/target\.focus\(\)/);
  assert.match(read("src/components/overlays/OverlayPrimitives.tsx"),/useOverlayDialog\(\{panelRef,returnRef,onClose\}\)/);
});

test("Dead original drawer shells and styles are removed",()=>{
  const foundational=read("app/styles/00-foundation-and-store.css");
  assert.doesNotMatch(foundational,/(?:^|\})\.overlay\{/);
  assert.doesNotMatch(foundational,/(?:^|\})\.drawer\{/);
  assert.doesNotMatch(foundational,/(?:^|\})\.drawer-head\{/);
  assert.doesNotMatch(foundational,/\.drawer-(?:body|foot)/);
});
