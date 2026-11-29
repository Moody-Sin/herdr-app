import { expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";

const read = async (name: string) => JSON.parse(await readFile(new URL(`../defaults/locales/${name}.json`, import.meta.url), "utf8")) as Record<string, string>;
const en = await read("en-US");
const zh = await read("zh-CN");
const root = new URL("../", import.meta.url);
const sources = (
  await Promise.all(
    ["defaults", "src"].map(async (folder) => {
      const names = (await readdir(new URL(folder, root), { recursive: true })) as string[];
      const wanted = names.filter((name) => name.endsWith(".js") || name.endsWith(".rs"));
      return Promise.all(wanted.map((name) => readFile(new URL(`${folder}/${name}`, root), "utf8")));
    }),
  )
).flat().join("\n");

test("simplified Chinese has a translation for every built-in key", () => {
  const translated = Object.keys(en).filter((key) => key !== "english.only");
  expect(Object.keys(zh).sort()).toEqual(translated.sort());
});

test("placeholder names match between languages", () => {
  const names = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const [key, text] of Object.entries(zh)) expect([key, names(text)]).toEqual([key, names(en[key])]);
});

test("every key the app asks for exists", () => {
  const asked = [...sources.matchAll(/\b(?:translate|tr)\(\s*"([^"]+)"/g)].map((m) => m[1]);
  expect([...new Set(asked)].filter((key) => !(key in en))).toEqual([]);
});

// win98 keys are looked up by English label text (win98-locales.test.ts), and the
// palette and group families are built from ids at run time.
const dynamic = (key: string) => key.startsWith("win98.") || key.startsWith("palette.") || key.startsWith("group.");

test("every other built-in key is named by the app", () => {
  const unused = Object.keys(en).filter((key) => key !== "english.only" && !dynamic(key) && !sources.includes(`"${key}"`));
  expect(unused).toEqual([]);
});
