import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";

const read = async (name: string) => JSON.parse(await readFile(new URL(`../defaults/locales/${name}.json`, import.meta.url), "utf8")) as Record<string, string>;
const en = await read("en-US");
const zh = await read("zh-CN");

test("simplified Chinese has a translation for every built-in key", () => {
  const translated = Object.keys(en).filter((key) => key !== "english.only");
  expect(Object.keys(zh).sort()).toEqual(translated.sort());
});

test("placeholder names match between languages", () => {
  const names = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const [key, text] of Object.entries(zh)) expect([key, names(text)]).toEqual([key, names(en[key])]);
});
