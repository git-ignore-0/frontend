import type { Paged } from "@/types";

/** Reads a list from its first page on, until it has at least `count` rows or ends. */
export async function readPages<Row extends { id: string }>(
  read: (cursor: string) => Promise<Paged<Row>>,
  count = 0,
): Promise<{ items: Row[]; nextCursor: string | null }> {
  const rows = new Map<string, Row>();
  let cursor = "1";
  for (;;) {
    const page = await read(cursor);
    const before = rows.size;
    // A new row moves the others down, so a page can repeat some of the one before.
    for (const row of page.items) if (!rows.has(row.id)) rows.set(row.id, row);
    const nextCursor = page.nextCursor ?? null;
    if (!nextCursor || rows.size >= count || rows.size === before)
      return { items: [...rows.values()], nextCursor };
    cursor = nextCursor;
  }
}
