export function onlyRow<Row>(rows: Row[]): Row {
  const [row] = rows;
  if (row === undefined) {
    throw new Error("The statement returned no row.");
  }
  return row;
}
