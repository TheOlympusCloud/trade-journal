import { describe, expect, it } from "vitest";
import { trailingMean } from "../src";

describe("a trailing moving average", () => {
  it("averages each value with the ones before it, fewer at the start", () => {
    expect(trailingMean([10, 20, 30, 40], 3)).toEqual([10, 15, 20, 30]);
  });

  it("is the values themselves over one day", () => {
    expect(trailingMean([7, 73, 50], 1)).toEqual([7, 73, 50]);
  });

  it("is empty without values", () => {
    expect(trailingMean([], 7)).toEqual([]);
  });
});
