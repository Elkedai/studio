/**
 * LEGACY COMPATIBILITY LAYER
 *
 * These utilities exist solely to bridge the gap between the current @nuxt/content
 * storage format (MarkdownRoot / minimark) and the upcoming native MarkdownDocument format.
 *
 * When @nuxt/content releases native MarkdownDocument body support:
 *   1. Delete this file
 *   2. Fix TypeScript errors at call sites:
 *      - host.ts      → remove the ensureComarkBody import + all db.get/list/create calls to it,
 *                       remove markdownRootFromComarkTree usage in db.upsert
 *      - compare.ts   → drop the comarkBody helper and normalizeLegacyBodyDifferences calls, compare ComarkTrees directly
 *      - generate.ts  → remove unbindComarkTree and padBlankLinesInComponents usage in contentFromMarkdownDocument
 *      - index.ts     → remove re-exports of ensureComarkBody, comarkTreeFromLegacyDocument and markdownRootFromComarkTree
 *      - tree.ts      → remove the bare fence handling in sanitizeDocumentTree
 *      - useDraftBase.ts → remove upgradeLegacyBodies + its host.document.utils.ensureComarkBody call
 */
import type { MarkdownRoot } from '@nuxt/content';
import type { DatabaseItem } from 'nuxt-studio/app';
import type { MarkdownDocument } from 'comark';
/**
 * Strip @nuxtjs/mdc ':key' JSON-binding artifacts from array/object attrs in a
 * comark-shaped body read straight from the dump (no MDC→Comark bridge). Without
 * this, comark renders such a prop as an inline `{:bar="[...]"}` literal instead of
 * a YAML block, producing a permanent phantom conflict. Scalar bindings are left
 * alone — comark round-trips those itself; stripping the colon would drop them.
 */
export declare function unbindComarkTree(tree: MarkdownDocument): MarkdownDocument;
/**
 * After an empty line, @nuxtjs/mdc infers a component's child indent from the next `:` line, even a deeply nested one.
 * A wrong guess hides the end of an indented fence, so the component swallows every block after it.
 * Indenting each empty line like its component keeps outer components from seeing it.
 * Blocks without an indented fence are left as written, so their files don't look reformatted.
 */
export declare function padBlankLinesInComponents(markdown: string): string;
/**
 * Convert a legacy stored document's body (MarkdownRoot/minimark) to a MarkdownDocument.
 * Used at DB read boundaries (db.get, db.list, db.create) to transparently upgrade
 * legacy documents to the new format before they reach the app.
 */
export declare function comarkTreeFromLegacyDocument(document: DatabaseItem): MarkdownDocument | null;
export declare function ensureComarkBody(document: DatabaseItem): DatabaseItem;
/**
 * Erase what comark and @nuxtjs/mdc read differently from the same file, so their trees can be compared.
 * Apply it to both sides of a comparison.
 */
export declare function normalizeLegacyBodyDifferences(tree: MarkdownDocument): MarkdownDocument;
/**
 * Convert a MarkdownDocument body back to the legacy compressed MarkdownRoot format for DB storage.
 * Used at the DB write boundary (db.upsert) to store documents in the current @nuxt/content format.
 */
export declare function markdownRootFromComarkTree(tree: MarkdownDocument): MarkdownRoot;
