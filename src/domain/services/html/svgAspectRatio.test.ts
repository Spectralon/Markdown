import { describe, it, expect } from "@jest/globals";
import { svgAspectRatio } from "./svgAspectRatio";

describe("svgAspectRatio", () => {
  it("uses explicit numeric width/height when present", () => {
    expect(
      svgAspectRatio('<svg width="100" height="20" viewBox="0 0 999 999"/>'),
    ).toBeCloseTo(5);
  });

  it("strips a px suffix on width/height", () => {
    expect(
      svgAspectRatio('<svg width="80px" height="20px"></svg>'),
    ).toBeCloseTo(4);
  });

  it("falls back to viewBox width/height when no explicit dims", () => {
    expect(svgAspectRatio('<svg viewBox="0 0 94 20"></svg>')).toBeCloseTo(4.7);
  });

  it("handles comma-separated viewBox", () => {
    expect(svgAspectRatio('<svg viewBox="0,0,40,20"></svg>')).toBeCloseTo(2);
  });

  it("ignores width/height of 0 and uses viewBox", () => {
    expect(
      svgAspectRatio('<svg width="0" height="0" viewBox="0 0 60 20"/>'),
    ).toBeCloseTo(3);
  });

  it("returns undefined when nothing is parseable", () => {
    expect(svgAspectRatio("<svg></svg>")).toBeUndefined();
    expect(svgAspectRatio("not svg")).toBeUndefined();
  });

  it("returns undefined for empty/nullish input", () => {
    expect(svgAspectRatio("")).toBeUndefined();
    expect(svgAspectRatio(null)).toBeUndefined();
    expect(svgAspectRatio(undefined)).toBeUndefined();
  });

  it("parses a realistic shields.io-style badge root with attrs across newlines", () => {
    const xml =
      '<svg xmlns="http://www.w3.org/2000/svg" width="94" height="20" role="img" aria-label="npm: v1">' +
      "<rect/></svg>";
    expect(svgAspectRatio(xml)).toBeCloseTo(4.7);
  });

  it("ignores a non-4-part viewBox", () => {
    expect(svgAspectRatio('<svg viewBox="0 0 100"></svg>')).toBeUndefined();
  });
});
