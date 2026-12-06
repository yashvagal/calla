import { describe, expect, it } from "vitest";
import { buildPreviewMonth } from "./signup-preview-calendar";

describe("buildPreviewMonth", () => {
  it("lays out the month starting on the right weekday", () => {
    // Nov 1, 2026 is a Sunday.
    const month = buildPreviewMonth(new Date(2026, 10, 10));
    expect(month.leadingBlanks).toBe(0);
    expect(month.days).toHaveLength(30);
    expect(month.month).toBe(10);
    expect(month.year).toBe(2026);
  });

  it("marks the next six weekdays after today and selects the first", () => {
    // Tue Nov 10, 2026: next weekdays are 11, 12, 13, 16, 17, 18.
    const month = buildPreviewMonth(new Date(2026, 10, 10));
    const available = month.days.filter((d) => d.available).map((d) => d.day);
    expect(available).toEqual([11, 12, 13, 16, 17, 18]);
    expect(month.days.filter((d) => d.selected).map((d) => d.day)).toEqual([11]);
  });

  it("never marks today, past days or weekends", () => {
    const month = buildPreviewMonth(new Date(2026, 10, 10));
    for (const d of month.days) {
      const weekday = new Date(2026, 10, d.day).getDay();
      if (d.day <= 10 || weekday === 0 || weekday === 6) expect(d.available).toBe(false);
    }
  });

  it("stops at the end of the month", () => {
    // Fri Jan 29, 2027: only a weekend is left in January.
    const month = buildPreviewMonth(new Date(2027, 0, 29));
    expect(month.leadingBlanks).toBe(5);
    expect(month.days.some((d) => d.available)).toBe(false);
    expect(month.days.some((d) => d.selected)).toBe(false);
  });

  it("handles a leap-year February", () => {
    const month = buildPreviewMonth(new Date(2028, 1, 25));
    expect(month.days).toHaveLength(29);
    expect(month.days.filter((d) => d.available).map((d) => d.day)).toEqual([28, 29]);
  });
});
