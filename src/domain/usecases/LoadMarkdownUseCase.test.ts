/**
 * Unit test for LoadMarkdownUseCase with a MOCKED MarkdownRepository port.
 *
 * Verifies it delegates straight to `repo.read(req)` and returns the document
 * unchanged (DIP: no I/O, no RN/Expo).
 */
import { describe, it, expect, jest } from "@jest/globals";
import {
  LoadMarkdownUseCase,
  type MarkdownRepository,
  type MarkdownDocument,
  type OpenFileRequest,
} from "@/domain";

function makeRepo(
  overrides: Partial<MarkdownRepository> = {},
): MarkdownRepository {
  return {
    getInitialIntentUrl: jest.fn<MarkdownRepository["getInitialIntentUrl"]>(
      async () => null,
    ),
    read: jest.fn<MarkdownRepository["read"]>(async () => ({
      content: "",
      fileName: null,
    })),
    subscribeToNewIntents: jest.fn<MarkdownRepository["subscribeToNewIntents"]>(
      () => () => {},
    ),
    subscribeToUrlIntents: jest.fn<MarkdownRepository["subscribeToUrlIntents"]>(
      () => () => {},
    ),
    pickFile: jest.fn<MarkdownRepository["pickFile"]>(async () => null),
    ...overrides,
  };
}

describe("LoadMarkdownUseCase", () => {
  it("delegates to repo.read with the exact request and returns its result", async () => {
    const doc: MarkdownDocument = { content: "# Hi", fileName: "hi.md" };
    const read = jest.fn<MarkdownRepository["read"]>(async () => doc);
    const repo = makeRepo({ read });
    const useCase = new LoadMarkdownUseCase(repo);

    const req: OpenFileRequest = { uri: "file:///hi.md", name: "hi.md" };
    const result = await useCase.execute(req);

    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith(req);
    expect(result).toBe(doc);
  });

  it("propagates repository read failures", async () => {
    const boom = new Error("read failed");
    const repo = makeRepo({
      read: jest.fn<MarkdownRepository["read"]>(async () => {
        throw boom;
      }),
    });
    const useCase = new LoadMarkdownUseCase(repo);

    await expect(
      useCase.execute({ uri: "file:///x.md", name: null }),
    ).rejects.toBe(boom);
  });
});
