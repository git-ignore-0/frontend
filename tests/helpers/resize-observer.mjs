/**
 * Installs a ResizeObserver, which jsdom lacks, for the length of test `t`. jsdom has no layout, so
 * the test calls the returned function after it has changed what is displayed.
 */
export function stubResizeObserver(t) {
  const observers = new Set();
  const previous = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class {
    constructor(callback) {
      this.callback = callback;
    }
    observe() {
      observers.add(this);
    }
    unobserve() {}
    disconnect() {
      observers.delete(this);
    }
  };
  t.after(() => {
    if (previous) globalThis.ResizeObserver = previous;
    else delete globalThis.ResizeObserver;
  });
  return () => {
    for (const observer of observers) observer.callback([], observer);
  };
}
