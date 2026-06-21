/**
 * Unit test for ToggleThemeUseCase with a fake ThemeRepository.
 *
 * Verifies it advances via `nextMode(current)` AND persists the new value
 * (the Auto -> Dark -> Light contract the Detox `theme-toggle` suite relies on),
 * returning the persisted mode. Pure TS, mocked port.
 */
import { describe, it, expect, jest } from "@jest/globals";
import {
  ToggleThemeUseCase,
  type ThemeRepository,
  type ThemeMode,
} from "@/domain";

function makeRepo(): { repo: ThemeRepository; saved: ThemeMode[] } {
  const saved: ThemeMode[] = [];
  const repo: ThemeRepository = {
    load: jest.fn<ThemeRepository["load"]>(async () => "auto"),
    save: jest.fn<ThemeRepository["save"]>(async (mode) => {
      saved.push(mode);
    }),
  };
  return { repo, saved };
}

describe("ToggleThemeUseCase", () => {
  it("auto -> dark and persists dark", async () => {
    const { repo, saved } = makeRepo();
    const result = await new ToggleThemeUseCase(repo).execute("auto");
    expect(result).toBe("dark");
    expect(repo.save).toHaveBeenCalledWith("dark");
    expect(saved).toEqual(["dark"]);
  });

  it("dark -> light and persists light", async () => {
    const { repo } = makeRepo();
    const result = await new ToggleThemeUseCase(repo).execute("dark");
    expect(result).toBe("light");
    expect(repo.save).toHaveBeenCalledWith("light");
  });

  it("light -> auto and persists auto (wraps the cycle)", async () => {
    const { repo } = makeRepo();
    const result = await new ToggleThemeUseCase(repo).execute("light");
    expect(result).toBe("auto");
    expect(repo.save).toHaveBeenCalledWith("auto");
  });

  it("persists before resolving (save is awaited)", async () => {
    const { repo, saved } = makeRepo();
    const promise = new ToggleThemeUseCase(repo).execute("auto");
    const result = await promise;
    // By the time the use-case resolves, the save side effect has run.
    expect(saved).toEqual([result]);
  });

  it("does not persist when the repository save rejects (error propagates)", async () => {
    const repo: ThemeRepository = {
      load: jest.fn<ThemeRepository["load"]>(async () => "auto"),
      save: jest.fn<ThemeRepository["save"]>(async () => {
        throw new Error("storage full");
      }),
    };
    await expect(new ToggleThemeUseCase(repo).execute("auto")).rejects.toThrow(
      "storage full",
    );
  });
});
