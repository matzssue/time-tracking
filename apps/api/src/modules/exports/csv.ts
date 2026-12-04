const FORMULA_START = /^[=+\-@\t\r]/;
const NEEDS_QUOTES = /[",\r\n]/;

// A spreadsheet runs a cell that starts with = + - or @ as a formula, also after a leading tab or
// carriage return, so a project name could run code.
function guardAgainstFormula(value: string): string {
  return FORMULA_START.test(value) ? `'${value}` : value;
}

function quoteIfNeeded(value: string): string {
  return NEEDS_QUOTES.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function toCsv(rows: readonly (readonly string[])[]): string {
  return rows
    .map((row) => row.map((value) => quoteIfNeeded(guardAgainstFormula(value))).join(","))
    .map((line) => `${line}\r\n`)
    .join("");
}
