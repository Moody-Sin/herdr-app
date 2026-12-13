import { expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";

// A built-in label that reaches the screen without a translation. The scan
// is deliberately narrow: it looks at the places a label is put on screen,
// not at every string in the file.
const patterns = [
  /\.child\("([^"]*[A-Za-z]{2}[^"]*)"/g,
  /\.child\(`([^`]*[A-Za-z]{2}[^`]*)`/g,
  /\.child\([^)\n]*\?\s*"([^"]*[A-Za-z]{2}[^"]*)"\s*:\s*"([^"]*[A-Za-z]{2}[^"]*)"\)/g,
  /\.tooltip\("([^"]*)"/g,
  /\.tooltip\(`([^`]*[A-Za-z]{2}[^`]*)`\)/g,
  /placeholder:\s*"([^"]*)"/g,
  /title:\s*"([^"]*)"/g,
  /text:\s*"([^"]*)"/g,
];

const roots = ["defaults/mods", "defaults/frame"];
const files = (
  await Promise.all(
    roots.map(async (root) => {
      const names = (await readdir(new URL(`../${root}/`, import.meta.url), { recursive: true })) as string[];
      return Promise.all(
        names
          .filter((name) => name.endsWith(".js"))
          .map((name) => readFile(new URL(`../${root}/${name}`, import.meta.url), "utf8")),
      );
    }),
  )
).flat();

// Not a label: a colour, a key, a path, a number or a piece of markup.
const noise = [
  /^#[0-9a-f]{3,8}$/i,
  /^[a-z0-9-_.]+$/,
  /^mods\//,
  /^Win98Menu$/,
  /^Herdr( 98)?$/,
  /^user@host$/,
  /^Copyright/,
  // A protocol, a placeholder of a code's own shape, a host name.
  /^SSH$/,
  /^herdr-invite\/2/,
  /^cloud\.herdr\.dev/,
  // A product's own name: WSL and hc stay as they are.
  /^WSL/,
  /^· hc/,
];

test("内置界面没有漏翻译的英文", () => {
  const leftover: string[] = [];
  for (const source of files) {
    const lines = source.split(/\r?\n/);
    lines.forEach((line, i) => {
      const trimmed = line.trim();
      if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) return;
      // The line already asks for a translation.
      if (/\btr\(|translate\(/.test(line)) return;
      for (const pattern of patterns) {
        for (const match of line.matchAll(pattern)) {
          for (const text of match.slice(1)) {
            if (!text || !/[A-Za-z]{2}/.test(text)) continue;
            if (noise.some((rule) => rule.test(text))) continue;
            // A template is made of fixed words and values: only the fixed
            // words are a label.
            for (const part of text.split(/\$\{[^}]*\}/g)) {
              if (!/[A-Za-z]{2}/.test(part)) continue;
              if (part.includes("?")) continue;
              if (noise.some((rule) => rule.test(part.trim()))) continue;
              leftover.push(part.trim());
            }
          }
        }
      }
    });
  }
  expect(leftover).toEqual([]);
});
