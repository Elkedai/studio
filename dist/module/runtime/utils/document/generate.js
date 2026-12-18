import { consola } from "consola";
import { ContentFileExtension } from "../../types/content.js";
import { parseMarkdown } from "comark";
import alert from "comark/plugins/alert";
import attributes from "comark/plugins/attributes";
import components from "comark/plugins/components";
import comarkEmoji from "comark/plugins/emoji";
import frontmatter from "comark/plugins/frontmatter";
import html from "comark/plugins/html";
import taskList from "comark/plugins/task-list";
import tocPlugin from "comark/plugins/toc";
import shiki from "comark/plugins/shiki";
import { renderMarkdown } from "comark/render";
import destr from "destr";
import { CORE_SCHEMA, dump, loadAll, mergeTag, timestampTag } from "js-yaml";
import { useHostMeta } from "../../composables/useMeta.js";
import { addPageTypeFields, generateStemFromId, getFileExtension } from "./utils.js";
import { cleanDataKeys } from "./schema.js";
import { comarkTreeFromLegacyDocument, padBlankLinesInComponents, unbindComarkTree } from "./legacy.js";
const logger = consola.withTag("Nuxt Studio");
export async function documentFromContent(id, content, options = { compress: true }) {
  const [_id, _hash] = id.split("#");
  const extension = getFileExtension(id);
  if (extension === ContentFileExtension.Markdown) {
    return await documentFromMarkdownContent(id, content, options);
  }
  if (extension === ContentFileExtension.YAML || extension === ContentFileExtension.YML) {
    return await documentFromYAMLContent(id, content);
  }
  if (extension === ContentFileExtension.JSON) {
    return await documentFromJSONContent(id, content);
  }
  return null;
}
export async function documentFromYAMLContent(id, content) {
  const data = loadAll(content, { schema: CORE_SCHEMA.withTags(timestampTag, mergeTag) })[0] || {};
  return documentFromData(id, "YAML", data);
}
export async function documentFromJSONContent(id, content) {
  return documentFromData(id, "JSON", destr(content));
}
function documentFromData(id, format, data) {
  let parsed = data;
  if (Array.isArray(data)) {
    logger.warn(`${format} array is not supported in ${id}, moving the array into the \`body\` key`);
    parsed = { body: data };
  }
  return {
    id,
    extension: getFileExtension(id),
    stem: generateStemFromId(id),
    meta: {},
    ...parsed
  };
}
export function isComarkTree(body) {
  return typeof body === "object" && body !== null && Array.isArray(body.nodes);
}
export async function documentFromMarkdownContent(id, content, options = { compress: true }) {
  const highlightTheme = useHostMeta().highlightTheme.value;
  const themes = highlightTheme ? {
    default: highlightTheme.default || "github-light",
    dark: highlightTheme.dark || "github-dark",
    light: highlightTheme.light || "github-light"
  } : { default: "github-light", dark: "github-dark" };
  const tree = await parseMarkdown(content, {
    autoClose: false,
    autoUnwrap: true,
    // Comark defaults minus linkify, so bare URLs keep their source form.
    registerDefaultPlugins: false,
    plugins: [
      frontmatter(),
      html(),
      alert(),
      taskList(),
      components(),
      attributes(),
      comarkEmoji(),
      // Inline highlighting throws on theme names comark can't load (code blocks fall back silently).
      shiki({ themes, inlineCode: false }),
      tocPlugin({ depth: 2, searchDepth: 2, title: "", links: [] })
    ]
  });
  const result = {
    id,
    meta: {},
    extension: "md",
    stem: generateStemFromId(id),
    body: tree,
    ...tree.frontmatter
  };
  if (options.collectionType === "page") {
    return addPageTypeFields(result);
  }
  return result;
}
export async function contentFromDocument(document) {
  const [id, _hash] = document.id.split("#");
  const extension = getFileExtension(id);
  if (extension === ContentFileExtension.Markdown) {
    return await contentFromMarkdownDocument(document);
  }
  if (extension === ContentFileExtension.YAML || extension === ContentFileExtension.YML) {
    return await contentFromYAMLDocument(document);
  }
  if (extension === ContentFileExtension.JSON) {
    return await contentFromJSONDocument(document);
  }
  return null;
}
export async function contentFromYAMLDocument(document) {
  return dump(cleanDataKeys(document), { lineWidth: -1 });
}
export async function contentFromJSONDocument(document) {
  return JSON.stringify(cleanDataKeys(document), null, 2);
}
export async function contentFromMarkdownDocument(document) {
  const tree = comarkTreeFromLegacyDocument(document);
  if (!tree) return "\n";
  const body = unbindComarkTree(tree);
  const markdown = await renderMarkdown(body, {
    blockAttributesStyle: "frontmatter"
  });
  return padBlankLinesInComponents(markdown) + "\n";
}
