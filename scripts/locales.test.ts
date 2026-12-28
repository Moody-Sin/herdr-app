import { expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";

const read = async (name: string) => JSON.parse(await readFile(new URL(`../defaults/locales/${name}.json`, import.meta.url), "utf8")) as Record<string, string>;
const en = await read("en-US");
const zh = await read("zh-CN");
const root = new URL("../", import.meta.url);
const files = (
  await Promise.all(
    ["defaults", "src"].map(async (folder) => {
      const names = (await readdir(new URL(folder, root), { recursive: true })) as string[];
      const wanted = names.filter((name) => name.endsWith(".js") || name.endsWith(".rs"));
      return Promise.all(wanted.map(async (name) => ({ name, content: await readFile(new URL(`${folder}/${name}`, root), "utf8") })));
    }),
  )
).flat();
const sources = files.map((file) => file.content).join("\n");

test("simplified Chinese has a translation for every built-in key", () => {
  const translated = Object.keys(en).filter((key) => key !== "english.only");
  expect(Object.keys(zh).sort()).toEqual(translated.sort());
});

test("placeholder names match between languages", () => {
  const names = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const [key, text] of Object.entries(zh)) expect([key, names(text)]).toEqual([key, names(en[key])]);
});

test("every key the app asks for exists", () => {
  const asked = [
    ...[...sources.matchAll(/\b(?:translate|tr)\(\s*"([^"]+)"/g)].map((m) => m[1]),
    ...[...sources.matchAll(/\blabel\(\s*"((?:group|palette)\.[^"]+)"/g)].map((m) => m[1]),
  ];
  expect([...new Set(asked)].filter((key) => !(key in en))).toEqual([]);
});

// win98 keys are looked up by English label text (win98-locales.test.ts), and
// the palette, group, help.action and help.section families are built from ids
// at run time.
const dynamic = (key: string) =>
  key.startsWith("win98.") ||
  key.startsWith("palette.") ||
  key.startsWith("group.") ||
  key.startsWith("help.action.") ||
  key.startsWith("help.section.") ||
  key.startsWith("layout.option.");

test("every other built-in key is named by the app", () => {
  const unused = Object.keys(en).filter((key) => key !== "english.only" && !dynamic(key) && !sources.includes(`"${key}"`));
  expect(unused).toEqual([]);
});

test("a machine's state is never shown as its identifier", () => {
  // The core reports a state as an identifier (`asleep`, `needs_login`).
  // Put on the screen as it is, it stays English in another language: the
  // state has to go through a key.
  const states = ["asleep", "connecting", "needs_login", "needs_update", "offline", "online", "reconnecting", "unavailable", "unreachable"];
  const leftover: string[] = [];
  for (const file of files) {
    if (!file.name.endsWith(".js")) continue;
    for (const [index, line] of file.content.split(/\r?\n/).entries()) {
      // The state read out of the machine list and put on the screen.
      if (!/\bstate\b/.test(line)) continue;
      if (!/\.(?:child|tooltip|text|label)\(/.test(line)) continue;
      // The state itself, not a comparison with it.
      const shown = line
        .replace(/\.state\s*(?:===|!==)\s*["'`][^"'`]*["'`]/g, "")
        .replace(/["'`][^"'`]*["'`]\s*(?:===|!==)\s*\.state\b/g, "");
      // The state put on the screen: an identifier, not text.
      if (!/\bstate\b/.test(shown)) continue;
      for (const state of states) {
        if (!new RegExp(`["'\`]${state}["'\`]`).test(shown)) continue;
        leftover.push(`${file.name}:${index + 1}: ${state}`);
      }
    }
  }
  expect(leftover).toEqual([]);
});

test("the fallback text in the code is the English text", () => {
  // A fallback that drifts from en-US shows one language while the app is in
  // another: the key is missing in one language and the other shows its own.
  const drift: string[] = [];
  for (const file of files) {
    if (!file.name.endsWith(".js")) continue;
    for (const match of file.content.matchAll(/\b(?:tr|label)\(\s*"([^"]+)"\s*,\s*"((?:[^"\\]|\\.)*)"/g)) {
      const key = match[1];
      const fallback = match[2].replace(/\\n/g, "\n").replace(/\\u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))).replace(/\\(.)/g, "$1");
      if (en[key] !== undefined && en[key] !== fallback) drift.push(`${key}: ${JSON.stringify(en[key])} ≠ ${JSON.stringify(fallback)}`);
    }
  }
  expect(drift).toEqual([]);
});

test("every layout option has a translation", async () => {
  // A layout's options are named by their own file, so a new option or a new
  // choice is missing from the locales until someone adds it by hand. A label
  // that is only a number (a gap width) needs no translation.
  const names = (await readdir(new URL("defaults/layouts/", root), { recursive: true })) as string[];
  const wanted = names.filter((name) => name.endsWith(".json"));
  const missing: string[] = [];
  for (const name of wanted) {
    const layout = JSON.parse(await readFile(new URL(`defaults/layouts/${name}`, root), "utf8")) as {
      options?: Record<string, { label?: string; description?: string; choices?: { value: string; label: string }[] }>;
    };
    const id = name.replace(/\.json$/, "");
    for (const [option, spec] of Object.entries(layout.options ?? {})) {
      const keys = [`layout.option.${id}.${option}.label`];
      if (spec.description) keys.push(`layout.option.${id}.${option}.description`);
      for (const choice of spec.choices ?? []) {
        if (/[A-Za-z]/.test(choice.label)) keys.push(`layout.option.${id}.${option}.choice.${choice.value}`);
      }
      for (const key of keys) if (!(key in en)) missing.push(key);
    }
  }
  expect(missing.sort()).toEqual([]);
});

test("every command the palette lists on its own has a translation", async () => {
  // A command the palette has no name for gets an English title made from its
  // own name, so it stays English in another language.
  const commands = await readFile(new URL("src/commands.rs", root), "utf8");
  const palette = await readFile(new URL("defaults/frame/palette/main.js", root), "utf8");
  const named = new Set([...palette.matchAll(/\["([a-z_.]+)",\s*\{/g)].map((m) => m[1]));
  const hidden = new Set(
    [...palette.matchAll(/const HIDDEN = new Set\(\[([\s\S]*?)\]\);/g)].flatMap((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((n) => n[1])),
  );
  const missing: string[] = [];
  for (const match of commands.matchAll(/cmd\(\s*"([^"]+)"\s*,\s*&\[(.*?)\]\s*,/gs)) {
    const name = match[1];
    if (named.has(name) || hidden.has(name)) continue;
    // A command that needs an argument asks for it, so the palette skips it.
    if ([...match[2].matchAll(/req\("([^"]+)"\)/g)].some((r) => r[1] !== "name")) continue;
    if (!(`palette.${name}` in en)) missing.push(`palette.${name}`);
  }
  expect(missing.sort()).toEqual([]);
});

test("every key binding with an argument has its own name", async () => {
  // A binding that names an argument (`pane.go:left`) is shown as the action
  // plus the argument. The argument is a word of its own, so it needs a key:
  // without one the list shows "聚焦窗格 left".
  const keys = JSON.parse(await readFile(new URL("defaults/keys.json", root), "utf8")) as Record<string, Record<string, string>>;
  const missing: string[] = [];
  for (const section of Object.values(keys)) {
    for (const action of Object.values(section)) {
      if (!action.includes(":")) continue;
      const [name, arg] = action.split(":", 2);
      // A number is a position, not a word.
      if (/^\d+$/.test(arg)) continue;
      // The text a person sends is theirs, not ours.
      if (name === "send") continue;
      const key = `help.action.${name}.${arg}`;
      if (!(key in en)) missing.push(key);
    }
  }
  expect(missing.sort()).toEqual([]);
});

test("every command a key binding names has a name of its own", async () => {
  // The keybind list shows the command's own name. A command with no key
  // falls back to its English name made of its parts: "app quit",
  // "window minimize". Both the shipped key files are read: the macOS one
  // binds commands the others do not.
  const missing: string[] = [];
  for (const file of ["defaults/keys.json", "defaults/keys.macos.json"]) {
    const keys = JSON.parse(await readFile(new URL(file, root), "utf8")) as Record<string, Record<string, string>>;
    for (const section of Object.values(keys)) {
      for (const action of Object.values(section)) {
        const name = action.split(":", 1)[0];
        // The text a person sends is theirs, not ours.
        if (name === "send") continue;
        const key = `help.action.${name}`;
        if (!(key in en)) missing.push(key);
      }
    }
  }
  expect([...new Set(missing)].sort()).toEqual([]);
});
