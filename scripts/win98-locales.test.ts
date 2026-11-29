import { expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";

const source = await Promise.all(await readdir(new URL("../defaults/mods/win98/", import.meta.url)))
  .then(async (names) => (await Promise.all(names.filter((name) => name.endsWith(".js")).map((name) => readFile(new URL(`../defaults/mods/win98/${name}`, import.meta.url), "utf8")))).join("\n"));
const zh = JSON.parse(await readFile(new URL("../defaults/locales/zh-CN.json", import.meta.url))) as Record<string, string>;
// Win98 labels lose their & access key before the lookup (kit.js keyOf).
const key = (text: string) => `win98.${text.replace(/&/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")}`;
const literals = (pattern: RegExp) => [...source.matchAll(pattern)].map((match) => match[1]);

test("Win98 的静态标签都有简体中文翻译", () => {
  const labels = [
    ...literals(/\blabel\("([^"]+)"/g),
    ...literals(/\b(?:btn|button|check|radio)\(\s*u\s*,\s*"[^"]*"\s*,\s*"([^"]+)"/g),
    ...literals(/\b(?:btn|button|check|radio)\(\s*u\s*,\s*`[^`]*`\s*,\s*"([^"]+)"/g),
  ];
  const missing = [...new Set(labels.map(key).filter((name) => !zh[name]))];
  expect(missing).toEqual([]);
});
