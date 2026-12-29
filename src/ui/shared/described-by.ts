/**
 * `attributes` for a Mantine input described by the given ids, in order. Mantine overwrites an
 * `aria-describedby` prop with its own error id, but applies `attributes.input` after it.
 */
export function describedByAttributes(...ids: (string | false | undefined)[]) {
  const value = ids.filter(Boolean).join(" ");
  return value ? { input: { "aria-describedby": value } } : undefined;
}
