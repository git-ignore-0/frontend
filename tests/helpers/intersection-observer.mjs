/**
 * Installs an IntersectionObserver, which jsdom lacks, that reports every observed element as in
 * view shortly after, as a browser does for one on screen. Returns the function that removes it.
 */
export function stubInView() {
  globalThis.IntersectionObserver = class {
    constructor(callback) {
      this.callback = callback;
    }
    observe() {
      this.timer = setTimeout(() => this.callback([{ isIntersecting: true }]), 0);
    }
    disconnect() {
      clearTimeout(this.timer);
    }
  };
  return () => {
    delete globalThis.IntersectionObserver;
  };
}
