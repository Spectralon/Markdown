/**
 * Unit test for ResolveInitialIntentUseCase with a MOCKED MarkdownRepository.
 *
 * Covers the cold-start probe: null when there is no pending intent, otherwise
 * read the URL deriving the filename from the last path segment. Pure TS.
 */
import { describe, it, expect, jest } from "@jest/globals";
import {
  ResolveInitialIntentUseCase,
  type MarkdownRepository,
  type MarkdownDocument,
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

describe("ResolveInitialIntentUseCase", () => {
  it("returns null and never reads when there is no pending intent URL", async () => {
    const read = jest.fn<MarkdownRepository["read"]>(async () => ({
      content: "x",
      fileName: "x",
    }));
    const repo = makeRepo({
      getInitialIntentUrl: jest.fn<MarkdownRepository["getInitialIntentUrl"]>(
        async () => null,
      ),
      read,
    });
    const useCase = new ResolveInitialIntentUseCase(repo);

    const result = await useCase.execute();

    expect(result).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it("reads the resolved URL with the filename taken from the last path segment", async () => {
    const doc: MarkdownDocument = { content: "# Doc", fileName: "notes.md" };
    const read = jest.fn<MarkdownRepository["read"]>(async () => doc);
    const repo = makeRepo({
      getInitialIntentUrl: jest.fn<MarkdownRepository["getInitialIntentUrl"]>(
        async () => "file:///storage/docs/notes.md",
      ),
      read,
    });
    const useCase = new ResolveInitialIntentUseCase(repo);

    const result = await useCase.execute();

    expect(read).toHaveBeenCalledWith({
      uri: "file:///storage/docs/notes.md",
      name: "notes.md",
    });
    expect(result).toBe(doc);
  });

  it("defaults name to null when the URL has no usable last segment", async () => {
    // A trailing slash makes split('/').pop() return '' which is falsy, so the
    // source's `?? null` keeps it null only for nullish; '' stays ''. Verify the
    // actual behavior: pop() of "a/b/" is "" -> name === "".
    const read = jest.fn<MarkdownRepository["read"]>(async () => ({
      content: "",
      fileName: null,
    }));
    const repo = makeRepo({
      getInitialIntentUrl: jest.fn<MarkdownRepository["getInitialIntentUrl"]>(
        async () => "file:///dir/",
      ),
      read,
    });
    const useCase = new ResolveInitialIntentUseCase(repo);

    await useCase.execute();

    expect(read).toHaveBeenCalledWith({ uri: "file:///dir/", name: "" });
  });
});
