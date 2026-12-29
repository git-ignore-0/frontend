/**
 * Reads one address of the site's own API. The returned function cancels it, and nothing is called
 * afterwards. A `done` that throws is a failure too. A `retry` above 0 makes the server read past
 * its cache; the address has a query already.
 */
export function readJson<T>(
  address: string,
  retry: number,
  done: (body: T) => void,
  failed: () => void,
) {
  const controller = new AbortController();
  const { signal } = controller;
  fetch(retry ? `${address}&retry=${retry}` : address, { cache: "no-store", signal })
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json() as Promise<T>;
    })
    .then((body) => {
      if (!signal.aborted) done(body);
    })
    .catch(() => {
      if (!signal.aborted) failed();
    });
  return () => controller.abort();
}
