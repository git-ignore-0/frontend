import { readFileSync } from "node:fs";

/** A source file without the spaces and line breaks a formatter adds, to match its text. */
export function compactSource(path) {
  return readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")
    .replace(/\s+/g, " ")
    .replace(/ ?([^\w\s$]) ?/g, "$1")
    .replace(/,([)\]}])/g, "$1");
}
