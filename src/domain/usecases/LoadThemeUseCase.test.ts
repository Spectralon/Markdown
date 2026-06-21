/**
 * Unit test for LoadThemeUseCase with a MOCKED ThemeRepository port.
 *
 * Verifies it delegates straight to `repo.load()` and returns the persisted
 * mode unchanged (DIP: no storage, no RN/Expo).
 */
import { describe, it, expect, jest } from "@jest/globals";
import {
  LoadThemeUseCase,
  type ThemeRepository,
  type ThemeMode,
} from "@/domain";

describe("LoadThemeUseCase", () => {
  it("returns the mode the repository loaded", async () => {
    const load = jest.fn<ThemeRepository["load"]>(async () => "light");
    const repo: ThemeRepository = {
      load,
      save: jest.fn<ThemeRepository["save"]>(async () => {}),
    };

    const result = await new LoadThemeUseCase(repo).execute();

    expect(load).toHaveBeenCalledTimes(1);
    const expected: ThemeMode = "light";
    expect(result).toBe(expected);
  });

  it("propagates repository load failures", async () => {
    const repo: ThemeRepository = {
      load: jest.fn<ThemeRepository["load"]>(async () => {
        throw new Error("load failed");
      }),
      save: jest.fn<ThemeRepository["save"]>(async () => {}),
    };

    await expect(new LoadThemeUseCase(repo).execute()).rejects.toThrow(
      "load failed",
    );
  });
});
