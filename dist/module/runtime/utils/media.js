import { join } from "pathe";
import { withLeadingSlash } from "ufo";
import { VIRTUAL_MEDIA_COLLECTION_NAME } from "./constants.js";
export function generateIdFromFsPath(fsPath) {
  return join(VIRTUAL_MEDIA_COLLECTION_NAME, fsPath);
}
export function generateStemFromFsPath(fsPath) {
  return fsPath.split(".").slice(0, -1).join(".");
}
const UNSAFE_KEY_CHAR_RE = /[?#\\\x00-\x1F\x7F]/;
const DOT_SEGMENT_RE = /^[.\s]+$/;
export function isSafeStorageKey(key) {
  let current = key;
  for (let i = 0; i < 5; i++) {
    if (UNSAFE_KEY_CHAR_RE.test(current) || current.split(/[:/]/).some((segment) => DOT_SEGMENT_RE.test(segment))) {
      return false;
    }
    let decoded;
    try {
      decoded = decodeURIComponent(current);
    } catch {
      return false;
    }
    if (decoded === current) {
      return true;
    }
    current = decoded;
  }
  return false;
}
export function mediaItemFieldsFromKey(key) {
  const fsPath = withLeadingSlash(key.replace(/:/g, "/"));
  return {
    id: generateIdFromFsPath(fsPath),
    extension: key.split(".").pop() || "",
    stem: generateStemFromFsPath(fsPath),
    path: fsPath,
    fsPath
  };
}
