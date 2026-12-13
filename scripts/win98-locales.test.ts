import { expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";

const source = await Promise.all(await readdir(new URL("../defaults/mods/win98/", import.meta.url)))
  .then(async (names) => (await Promise.all(names.filter((name) => name.endsWith(".js")).map((name) => readFile(new URL(`../defaults/mods/win98/${name}`, import.meta.url), "utf8")))).join("\n"));
const en = JSON.parse(await readFile(new URL("../defaults/locales/en-US.json", import.meta.url))) as Record<string, string>;
const zh = JSON.parse(await readFile(new URL("../defaults/locales/zh-CN.json", import.meta.url))) as Record<string, string>;
// Win98 labels lose their & access key before the lookup (kit.js keyOf).
const key = (text: string) => `win98.${text.replace(/&/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")}`;
// A label whose English text is its own key names it (kit.js keyOfOwn): two
// labels can share their words and differ only in their access key.
const ownKey = (text: string) => (text.startsWith("win98.") ? text : key(text));
const literals = (pattern: RegExp) => [...source.matchAll(pattern)].map((match) => match[1]);

test("Win98 的静态标签都有简体中文翻译", () => {
  const labels = [
    ...literals(/\blabel\("([^"]+)"/g),
    ...literals(/\b(?:btn|button|check|radio)\(\s*u\s*,\s*"[^"]*"\s*,\s*"([^"]+)"/g),
    ...literals(/\b(?:btn|button|check|radio)\(\s*u\s*,\s*`[^`]*`\s*,\s*"([^"]+)"/g),
    // The other ways a built-in label reaches the screen.
    ...literals(/\{\s*label:\s*"([^"]+)"/g),
    ...literals(/\b(?:title|tooltip|text):\s*"([^"]+)"/g),
    ...literals(/openDialog\("(?:prompt|message|confirm)",\s*\{\s*title:\s*"([^"]+)"/g),
  ];
  // A colour, a layout name and a context are not labels.
  const noise = /^(?:#[0-9a-f]{3,8}|Win98Menu)$/;
  const missing = [...new Set(labels.filter((text) => !noise.test(text)).map(ownKey).filter((name) => !zh[name]))];
  expect(missing).toEqual([]);
});

test("Win98 的内置标签没有被原样留在英文里", () => {
  const untranslated = Object.keys(en).filter((name) => name.startsWith("win98.") && en[name] === zh[name]);
  expect(untranslated).toEqual([]);
});

test("Win98 的访问键在中文里也还在", () => {
  // English marks an access key with &; Chinese writes it as (&X). A label
  // that loses it has no underlined letter, so the menu looks broken.
  const access = (text: string) => {
    const marker = text.match(/&(.?)/);
    return marker ? marker[1].toUpperCase() : null;
  };
  const lost = Object.keys(en)
    .filter((name) => name.startsWith("win98.") && access(en[name]))
    .filter((name) => access(zh[name]) !== access(en[name]))
    .map((name) => `${name}: ${JSON.stringify(en[name])} → ${JSON.stringify(zh[name])}`);
  expect(lost).toEqual([]);
});

test("每个 Win98 标签的英文原文就是它自己的文案", () => {
  // A label is looked up by its English text. If the locale holds different
  // words, the label shows the locale's: the access key and the trailing
  // dots of the original are lost.
  const labels = [
    ...literals(/\blabel\("([^"]+)"/g),
    ...literals(/\b(?:btn|button|check|radio)\(\s*u\s*,\s*"[^"]*"\s*,\s*"([^"]+)"/g),
    ...literals(/\b(?:btn|button|check|radio)\(\s*u\s*,\s*`[^`]*`\s*,\s*"([^"]+)"/g),
    ...literals(/\{\s*label:\s*"([^"]+)"/g),
    ...literals(/\b(?:title|tooltip|text):\s*"([^"]+)"/g),
    ...literals(/openDialog\("(?:prompt|message|confirm)",\s*\{\s*title:\s*"([^"]+)"/g),
  ];
  const drift: string[] = [];
  for (const text of new Set(labels)) {
    const name = ownKey(text);
    // A label that names its own key carries its English text elsewhere.
    if (text.startsWith("win98.")) continue;
    if (en[name] === undefined) continue;
    if (en[name] !== text) drift.push(`${name}: ${JSON.stringify(text)} ≠ ${JSON.stringify(en[name])}`);
  }
  expect(drift).toEqual([]);
});
