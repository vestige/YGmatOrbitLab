import { describe, expect, it } from "vitest";
import { formatElapsed, formatJst, formatUtc, formatUtcInput, parseUtc } from "./timeFormat";

describe("timeFormat", () => {
  const d = new Date(Date.UTC(2026, 10, 16, 9, 30, 0, 999));

  it("formats UTC and JST with 24h zero padding", () => {
    expect(formatUtc(d)).toBe("2026-11-16 09:30:00 UTC");
    expect(formatJst(d)).toBe("2026-11-16 18:30:00 JST");
    expect(formatUtcInput(d)).toBe("2026-11-16 09:30:00");
  });

  it("rolls JST over the date boundary", () => {
    expect(formatJst(new Date(Date.UTC(2026, 11, 31, 15, 0, 0)))).toBe("2027-01-01 00:00:00 JST");
  });

  it("parses the input format with or without the UTC suffix", () => {
    expect(parseUtc("2026-01-01 12:00:00")?.toISOString()).toBe("2026-01-01T12:00:00.000Z");
    expect(parseUtc(" 2026-01-01 12:00:00 UTC ")?.toISOString()).toBe("2026-01-01T12:00:00.000Z");
  });

  it("rejects other formats and impossible dates", () => {
    for (const bad of ["2026-01-01T12:00:00", "2026-1-1 12:00:00", "2026-02-30 00:00:00", "2026-01-01 24:00:00", ""]) {
      expect(parseUtc(bad)).toBeUndefined();
    }
  });

  it("formats elapsed time beyond 24 hours", () => {
    expect(formatElapsed(0)).toBe("00:00:00");
    expect(formatElapsed(86400)).toBe("24:00:00");
    expect(formatElapsed(3723.9)).toBe("01:02:03");
  });
});
