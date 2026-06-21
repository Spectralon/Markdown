/**
 * ResolveInitialIntentUseCase — cold-start deep-link probe.
 *
 * Depends ONLY on the `MarkdownRepository` port (DIP). Resolves the document to
 * show on cold start, or null when there is no pending intent. Extracted from
 * the cold-start probe in `App.tsx` (V7).
 *
 * The filename is derived from the URL's last path segment (mirrors the
 * `url.split('/').pop()` behavior), defaulting to null when absent.
 */
import type { MarkdownDocument } from "../entities/MarkdownDocument";
import type { MarkdownRepository } from "../repositories/MarkdownRepository";

export class ResolveInitialIntentUseCase {
  constructor(private readonly repo: MarkdownRepository) {}

  async execute(): Promise<MarkdownDocument | null> {
    const url = await this.repo.getInitialIntentUrl();
    if (!url) return null;
    const name = url.split("/").pop() ?? null;
    return this.repo.read({ uri: url, name });
  }
}
