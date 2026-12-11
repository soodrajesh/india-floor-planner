import { describe, expect, it } from "vitest";
import { areaFtToDisplay, ftToDisplay, parseLengthToFt, snapPx } from "@/lib/units";
import { PX_PER_FT } from "@/lib/constants";

describe("ftToDisplay", () => {
  it("formats feet and inches", () => {
    expect(ftToDisplay(12, "ft")).toBe("12′");
    expect(ftToDisplay(12.5, "ft")).toBe("12′ 6″");
  });
  it("carries rounded-up inches into feet", () => {
    expect(ftToDisplay(11.999, "ft")).toBe("12′");
  });
  it("keeps the sign of negative lengths", () => {
    expect(ftToDisplay(-1.5, "ft")).toBe("-1′ 6″");
  });
  it("formats metres", () => {
    expect(ftToDisplay(10, "m")).toBe("3.05 m");
  });
  it("does not print NaN", () => {
    expect(ftToDisplay(NaN, "ft")).toBe("—");
  });
});

describe("parseLengthToFt", () => {
  it.each([
    ["12", 12],
    ["12'", 12],
    [`12' 6"`, 12.5],
    ["12 ft 6 in", 12.5],
  ])("parses %s", (raw, expected) => {
    expect(parseLengthToFt(raw, "ft")).toBeCloseTo(expected);
  });
  it("parses metres", () => {
    expect(parseLengthToFt("3.048", "m")).toBeCloseTo(10);
  });
  it.each(["", "abc", "0", "-3", "12 x"])("rejects %j", (raw) => {
    expect(parseLengthToFt(raw, "ft")).toBeNull();
  });
});

describe("misc units", () => {
  it("converts area", () => {
    expect(areaFtToDisplay(100, "ft")).toBe("100 sq ft");
    expect(areaFtToDisplay(100, "m")).toBe("9.3 sq m");
  });
  it("snaps to the foot grid only when asked", () => {
    expect(snapPx(PX_PER_FT * 2.4, true)).toBe(PX_PER_FT * 2);
    expect(snapPx(PX_PER_FT * 2.4, false)).toBe(PX_PER_FT * 2.4);
  });
});
