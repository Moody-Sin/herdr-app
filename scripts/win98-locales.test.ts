import { expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";

const files = await Promise.all(await readdir(new URL("../defaults/mods/win98/", import.meta.url)))
  .then(async (names) => (await Promise.all(names.filter((name) => name.endsWith(".js")).map(async (name) => ({
    name,
    source: await readFile(new URL(`../defaults/mods/win98/${name}`, import.meta.url), "utf8"),
  })))));
const source = files.map((file) => file.source).join("\n");
const en = JSON.parse(await readFile(new URL("../defaults/locales/en-US.json", import.meta.url))) as Record<string, string>;
const zh = JSON.parse(await readFile(new URL("../defaults/locales/zh-CN.json", import.meta.url))) as Record<string, string>;
// Win98 labels lose their & access key before the lookup (kit.js keyOf).
const key = (text: string) => `win98.${text.replace(/&/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")}`;
// A label whose English text is its own key names it (kit.js keyOfOwn): two
// labels can share their words and differ only in their access key.
const ownKey = (text: string) => (text.startsWith("win98.") ? text : key(text));
const literals = (pattern: RegExp) => [...source.matchAll(pattern)].map(found).filter((text): text is string => text !== undefined);

// Every way a built-in Win98 label reaches the screen.
const labelPatterns = [
  /\blabel\("([^"]+)"/g,
  /\b(?:btn|button|check|radio)\(\s*u\s*,\s*"[^"]*"\s*,\s*"([^"]+)"/g,
  /\b(?:btn|button|check|radio)\(\s*u\s*,\s*`[^`]*`\s*,\s*"([^"]+)"/g,
  // The other ways a built-in label reaches the screen.
  /\{\s*label:\s*"([^"]+)"/g,
  /\b(?:title|tooltip|text):\s*"([^"]+)"/g,
  /openDialog\("(?:prompt|message|confirm)",\s*\{\s*title:\s*"([^"]+)"/g,
  // A menu entry: its first item is the label.
  /\[\s*"([^"]{2,40})"\s*,\s*"[a-z]+"\s*\]/g,
  // The taskbar's and the games' own menu items.
  /\bitem\(\s*"([^"]{2,40})"/g,
  /\bgo:\s*"([^"]{2,40})"/g,
];

// A colour, a layout name, a font and a context are not labels.
const noise = /^(?:#[0-9a-f]{3,8}|Win98Menu|Arial|Herd|Herd 98)$/;
// Not a label: a game state, a shared-store key, or the name a menu is
// chosen by (`["Game", "Help"]` in the solitaire menu).
const notALabel = /^(?:ready|playing|won|lost|Game|Help|win98\.[a-z0-9_]+)$/;

// The label a pattern found, if it found one.
const found = (match: RegExpMatchArray) => match[1];

test("Win98 的静态标签都有简体中文翻译", () => {
  const labels = labelPatterns.flatMap((pattern) => literals(pattern));
  const missing = [...new Set(labels
    .filter((text) => !noise.test(text))
    .filter((text) => !notALabel.test(text))
    .map(ownKey)
    .filter((name) => !zh[name]))];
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
  const labels = labelPatterns.flatMap((pattern) => literals(pattern));
  const drift: string[] = [];
  for (const text of new Set(labels)) {
    const name = ownKey(text);
    // A label that names its own key carries its English text elsewhere.
    if (text.startsWith("win98.")) continue;
    if (noise.test(text)) continue;
    if (notALabel.test(text)) continue;
    if (en[name] === undefined) continue;
    if (en[name] !== text) drift.push(`${name}: ${JSON.stringify(text)} ≠ ${JSON.stringify(en[name])}`);
  }
  expect(drift).toEqual([]);
});

test("Win98 的标签不会在翻译之后再查一次", () => {
  // A menu item's label holds the locale's text; `label()` looks it up again
  // by its English words. The second lookup finds another entry and shows
  // its text: the original's access key and trailing dots are lost.
  // `kit.js` remembers what it translated; a label already in that set is
  // shown as it is.
  const translated = new Set<string>();
  const lookup = (text: string) => {
    const value = en[text] ?? text;
    translated.add(value);
    return value;
  };
  // The texts a menu item holds: the locale's text for a key.
  const items = [...source.matchAll(/\{\s*label:\s*tr\(\s*"(win98\.[a-z0-9_]+)"/g)].map((match) => match[1]);
  const drift: string[] = [];
  for (const name of items) {
    const value = lookup(name);
    // The second lookup, the way `label()` does it.
    const second = translated.has(value) ? value : (en[key(value)] ?? value);
    if (second !== value) drift.push(`${name}: ${JSON.stringify(value)} → ${JSON.stringify(second)}`);
  }
  expect(drift).toEqual([]);
});

test("Win98 的标签的英文原文与 locale 一致", () => {
  // `tr("key", "English")` shows the locale's text when there is one and the
  // English otherwise. If the two differ, the label shows one of them and
  // not the other: a person in one language sees text the other does not.
  const drift: string[] = [];
  // The fallback in the source is written with escapes; the locale holds the
  // text itself.
  const unescape = (text: string) => text
    .replace(/\\n/g, "\n")
    .replace(/\\u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, "\\");
  for (const match of source.matchAll(/\btr\(\s*"(win98\.[a-z0-9_]+)"\s*,\s*"((?:[^"\\]|\\.)*)"/g)) {
    const [, name, fallback] = match;
    if (en[name] === undefined) continue;
    if (en[name] !== unescape(fallback)) drift.push(`${name}: ${JSON.stringify(unescape(fallback))} ≠ ${JSON.stringify(en[name])}`);
  }
  expect(drift).toEqual([]);
});
