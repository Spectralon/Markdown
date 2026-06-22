/**
 * Unit tests for parseImgAttrs / parsePAlign (ARCHITECTURE.md §11.11).
 */
import { describe, it, expect } from "@jest/globals";
import { parseImgAttrs, parsePAlign, MAX_DIMENSION } from "@/domain";

describe("parsePAlign", () => {
  it("maps center/middle → center", () => {
    expect(parsePAlign({ align: "center" })).toBe("center");
    expect(parsePAlign({ align: "MIDDLE" })).toBe("center");
  });
  it("maps right → right, left/default → left", () => {
    expect(parsePAlign({ align: "right" })).toBe("right");
    expect(parsePAlign({ align: "left" })).toBe("left");
    expect(parsePAlign({})).toBe("left");
    expect(parsePAlign({ align: "garbage" })).toBe("left");
  });
});

describe("parseImgAttrs", () => {
  it("extracts src/alt/width/height/align", () => {
    const r = parseImgAttrs({
      src: "https://x/a.png",
      alt: "logo",
      width: "150",
      height: "32",
      align: "center",
    });
    expect(r).toEqual({
      src: "https://x/a.png",
      alt: "logo",
      width: 150,
      height: 32,
      align: "center",
    });
  });

  it("parses px-suffixed and floors decimals", () => {
    expect(parseImgAttrs({ src: "x", width: "100px" }).width).toBe(100);
    expect(parseImgAttrs({ src: "x", height: "33.9" }).height).toBe(33);
  });

  it("clamps oversized dimensions to MAX_DIMENSION", () => {
    const r = parseImgAttrs({ src: "x", width: "999999", height: "888888" });
    expect(r.width).toBe(MAX_DIMENSION);
    expect(r.height).toBe(MAX_DIMENSION);
  });

  it("returns undefined for invalid/zero/negative dimensions", () => {
    expect(parseImgAttrs({ src: "x", width: "abc" }).width).toBeUndefined();
    expect(parseImgAttrs({ src: "x", width: "0" }).width).toBeUndefined();
    expect(parseImgAttrs({ src: "x", width: "-10" }).width).toBeUndefined();
  });

  it("defaults missing src/alt", () => {
    const r = parseImgAttrs({});
    expect(r.src).toBe("");
    expect(r.alt).toBe("");
    expect(r.align).toBeUndefined();
  });
});
