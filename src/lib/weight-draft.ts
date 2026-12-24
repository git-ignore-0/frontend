/** Digits of a weight in kg before the decimal separator. */
export const WEIGHT_WHOLE_DIGITS = 7;
/** Digits after it: down to the gram. */
export const WEIGHT_DECIMAL_DIGITS = 3;

/**
 * What a weight field keeps of the text typed into it: digits and one decimal separator, written
 * as `separator` whichever of `.` and `,` was typed. Later separators and digits past the limits
 * are dropped.
 */
export function weightDraft(text: string, separator: "," | "."): string {
  let whole = "";
  let decimal = "";
  let separated = false;
  for (const char of text) {
    if (char === "," || char === ".") separated = true;
    else if (char < "0" || char > "9") continue;
    else if (!separated) whole = whole.length < WEIGHT_WHOLE_DIGITS ? whole + char : whole;
    else decimal = decimal.length < WEIGHT_DECIMAL_DIGITS ? decimal + char : decimal;
  }
  return separated ? `${whole}${separator}${decimal}` : whole;
}
