/**
 * LoadMarkdownUseCase — read a markdown document for a given request.
 *
 * Lightweight use-case class. Depends ONLY on the `MarkdownRepository` port via
 * constructor injection (DIP). Replaces the I/O previously embedded in
 * `store/markdownStore.ts` `loadFile` (V1/V7).
 */
import type { MarkdownDocument } from "../entities/MarkdownDocument";
import type { OpenFileRequest } from "../entities/OpenFileRequest";
import type { MarkdownRepository } from "../repositories/MarkdownRepository";

export class LoadMarkdownUseCase {
  constructor(private readonly repo: MarkdownRepository) {}

  execute(req: OpenFileRequest): Promise<MarkdownDocument> {
    return this.repo.read(req);
  }
}
