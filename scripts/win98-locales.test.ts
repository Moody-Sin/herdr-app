import { expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";

const source = await Promise.all(await readdir(new URL("../defaults/mods/win98/", import.meta.url)))
  .then(async (names) => (await Promise.all(names.filter((name) => name.endsWith(".js")).map((name) => readFile(new URL(`../defaults/mods/win98/${name}`, import.meta.url), "utf8")))).join("\n"));
const zh = JSON.parse(await readFile(new URL("../defaults/locales/zh-CN.json", import.meta.url))) as Record<string, string>;
const key = (text: string) => `win98.${text.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")}`;

test("Win98 的静态标签都有简体中文翻译", () => {
  const labels = [...source.matchAll(/\blabel\("([^"]+)"/g)].map((match) => match[1]);
  const missing = [...new Set(labels.map(key).filter((name) => !zh[name]))];
  expect(missing).toEqual([]);
});
