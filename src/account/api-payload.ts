// Reads what Core answers, and refuses an answer of another shape.
import type { Paged } from "@/types";
import { AccountApiError } from "./account-api.ts";

export type JsonRecord = Record<string, unknown>;
type PageMeta = { page: number; page_size: number; total: number };

export function record(value: unknown): JsonRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AccountApiError("invalid_response", 502);
  }
  return value as JsonRecord;
}

export function string(value: unknown): string {
  if (typeof value !== "string" || !value) throw new AccountApiError("invalid_response", 502);
  return value;
}

export function integer(value: unknown, minimum = 0): number {
  if (!Number.isInteger(value) || Number(value) < minimum) {
    throw new AccountApiError("invalid_response", 502);
  }
  return Number(value);
}

function pageMeta(value: unknown): PageMeta {
  const meta = record(value);
  return {
    page: integer(meta.page, 1),
    page_size: integer(meta.page_size, 1),
    total: integer(meta.total),
  };
}

function nextCursor(meta: PageMeta): string | null {
  return meta.page * meta.page_size < meta.total ? String(meta.page + 1) : null;
}

export function pageItems<T>(payload: JsonRecord, mapper: (value: unknown) => T): Paged<T> {
  if (!Array.isArray(payload.data)) throw new AccountApiError("invalid_response", 502);
  const meta = pageMeta(payload.meta);
  return {
    items: payload.data.map(mapper),
    nextCursor: nextCursor(meta),
  };
}

export function pageFromCursor(cursor?: string | null): number {
  return cursor && /^[1-9]\d*$/.test(cursor) ? Number(cursor) : 1;
}
