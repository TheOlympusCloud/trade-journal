import { describe, expect, it } from "vitest";
import { yearToDateRoi, ytdRoiAverage } from "../src";

const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d);
const at = (m: number, d: number) => Date.UTC(2000, m - 1, d);

describe("year-to-date ROI", () => {
  it("is each day's price over the year's first price, starting again every year", () => {
    const years = yearToDateRoi([
      { time: day(2023, 1, 1), price: 100 },
      { time: day(2023, 6, 1), price: 150 },
      { time: day(2023, 12, 31), price: 50 },
      { time: day(2024, 1, 1), price: 40 },
      { time: day(2024, 3, 1), price: 80 },
    ]);
    expect(years).toEqual([
      {
        year: 2023,
        points: [
          { at: at(1, 1), roi: 1 },
          { at: at(6, 1), roi: 1.5 },
          { at: at(12, 31), roi: 0.5 },
        ],
      },
      {
        year: 2024,
        points: [
          { at: at(1, 1), roi: 1 },
          { at: at(3, 1), roi: 2 },
        ],
      },
    ]);
  });

  it("puts every year on one calendar, with 29 February in its place", () => {
    const [leap, plain] = yearToDateRoi([
      { time: day(2024, 2, 29), price: 1 },
      { time: day(2024, 3, 1), price: 1 },
      { time: day(2025, 3, 1), price: 1 },
    ]);
    expect(leap!.points.map((p) => p.at)).toEqual([at(2, 29), at(3, 1)]);
    expect(plain!.points.map((p) => p.at)).toEqual([at(3, 1)]);
  });

  it("measures a year that starts after 1 January from its first price, in time order", () => {
    const [first] = yearToDateRoi([
      { time: day(2010, 12, 31), price: 0.3 },
      { time: day(2010, 7, 18), price: 0.06 },
      { time: day(2010, 7, 19), price: NaN },
      { time: day(2010, 7, 20), price: 0 },
    ]);
    expect(first!.points).toEqual([
      { at: at(7, 18), roi: 1 },
      { at: at(12, 31), roi: 5 },
    ]);
  });

  it("is empty without prices", () => {
    expect(yearToDateRoi([])).toEqual([]);
  });
});

describe("the average year", () => {
  it("is the geometric mean across years, with the spread of their log ROI", () => {
    const average = ytdRoiAverage([
      {
        year: 2021,
        points: [
          { at: at(1, 1), roi: 1 },
          { at: at(6, 1), roi: 2 },
        ],
      },
      {
        year: 2022,
        points: [
          { at: at(1, 1), roi: 1 },
          { at: at(6, 1), roi: 0.5 },
        ],
      },
      {
        year: 2023,
        points: [
          { at: at(1, 1), roi: 1 },
          { at: at(12, 31), roi: 3 },
        ],
      },
    ]);
    expect(average).toEqual([
      { at: at(1, 1), mean: 1, sd: 0, years: 3 },
      { at: at(6, 1), mean: 1, sd: expect.closeTo(Math.LN2, 12), years: 2 },
      { at: at(12, 31), mean: expect.closeTo(3, 12), sd: 0, years: 1 },
    ]);
    // A one-σ band around the mean is the two years themselves: ×2 and ÷2.
    const { mean, sd } = average[1]!;
    expect(mean * Math.exp(sd)).toBeCloseTo(2, 12);
    expect(mean * Math.exp(-sd)).toBeCloseTo(0.5, 12);
  });

  it("stands on the same years every day: no 29 February, no year starting after 1 January", () => {
    const years = yearToDateRoi([
      { time: day(2010, 7, 18), price: 1 },
      { time: day(2010, 12, 31), price: 5 },
      { time: day(2023, 1, 1), price: 1 },
      { time: day(2023, 2, 28), price: 1 },
      { time: day(2023, 3, 1), price: 1 },
      { time: day(2024, 1, 1), price: 1 },
      { time: day(2024, 2, 28), price: 2 },
      { time: day(2024, 2, 29), price: 2 },
      { time: day(2024, 3, 1), price: 2 },
    ]);
    expect(ytdRoiAverage(years).map((d) => [d.at, d.years])).toEqual([
      [at(1, 1), 2],
      [at(2, 28), 2],
      [at(3, 1), 2],
    ]);
  });
});
