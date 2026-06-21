/**
 * Unit tests for replaceEmojiShortcodes (Fix 3).
 */
import { describe, it, expect } from "@jest/globals";
import { replaceEmojiShortcodes, EMOJI_SHORTCODES } from "@/domain";

describe("replaceEmojiShortcodes", () => {
  it("replaces the :trophy: shortcode used in examples/README.md", () => {
    expect(replaceEmojiShortcodes(":trophy: Mermaid won")).toBe(
      "🏆 Mermaid won",
    );
  });

  it("replaces the common GitHub set", () => {
    expect(replaceEmojiShortcodes(":rocket:")).toBe("🚀");
    expect(replaceEmojiShortcodes(":sparkles:")).toBe("✨");
    expect(replaceEmojiShortcodes(":tada:")).toBe("🎉");
    expect(replaceEmojiShortcodes(":warning:")).toBe("⚠️");
    expect(replaceEmojiShortcodes(":white_check_mark:")).toBe("✅");
    expect(replaceEmojiShortcodes(":bug:")).toBe("🐛");
    expect(replaceEmojiShortcodes(":books:")).toBe("📚");
  });

  it("replaces multiple shortcodes in one string", () => {
    expect(replaceEmojiShortcodes(":rocket: ship it :tada:")).toBe(
      "🚀 ship it 🎉",
    );
  });

  it("handles +1 / -1 style shortcodes", () => {
    expect(replaceEmojiShortcodes(":+1:")).toBe("👍");
    expect(replaceEmojiShortcodes(":-1:")).toBe("👎");
  });

  it("is case-insensitive on the shortcode name", () => {
    expect(replaceEmojiShortcodes(":TROPHY:")).toBe("🏆");
  });

  it("leaves unknown shortcodes untouched", () => {
    expect(replaceEmojiShortcodes(":not_a_real_emoji:")).toBe(
      ":not_a_real_emoji:",
    );
  });

  it("does not touch text without colons", () => {
    expect(replaceEmojiShortcodes("plain text")).toBe("plain text");
  });

  it("does not mangle a lone colon or ratio-like text", () => {
    expect(replaceEmojiShortcodes("a:b")).toBe("a:b");
    expect(replaceEmojiShortcodes("ratio 16:9 here")).toBe("ratio 16:9 here");
  });

  it("returns non-strings unchanged (defensive)", () => {
    // @ts-expect-error testing runtime guard
    expect(replaceEmojiShortcodes(undefined)).toBe(undefined);
  });

  it("every mapped glyph is a non-empty string", () => {
    for (const [name, glyph] of Object.entries(EMOJI_SHORTCODES)) {
      expect(typeof glyph).toBe("string");
      expect(glyph.length).toBeGreaterThan(0);
      expect(name.length).toBeGreaterThan(0);
    }
  });
});
