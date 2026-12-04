import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("R-4.9.1 puts a quote before values a spreadsheet would run as a formula", () => {
    expect(toCsv([["=HYPERLINK(1)", "+1", "-1,5", "@SUM(A1)", "\t=1", "Harbour Bridge"]])).toBe(
      `'=HYPERLINK(1),'+1,"'-1,5",'@SUM(A1),'\t=1,Harbour Bridge\r\n`,
    );
  });
});
