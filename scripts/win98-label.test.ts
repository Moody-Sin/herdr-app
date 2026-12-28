import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

// The Win98 label lookup, run against the shipped locales.
//
// `kit.js` looks a label up by its English text (`keyOf`), unless the text
// names its own key (`keyOfOwn`). A label that was already translated is not
// looked up again: its text normalizes to another key, and that entry's text
// would replace it (the access key and the trailing dots are lost).
const en = JSON.parse(readFileSync(new URL("../defaults/locales/en-US.json", import.meta.url), "utf8")) as Record<string, string>;
const zh = JSON.parse(readFileSync(new URL("../defaults/locales/zh-CN.json", import.meta.url), "utf8")) as Record<string, string>;

// The helpers from kit.js, with the elements they build stubbed out: only
// the text matters here.
const stub = `
const make = () => {
  const el = { parts: [] };
  const proxy = new Proxy(el, {
    get(target, prop) {
      if (prop === "parts") return target.parts;
      if (prop === "child") {
        return (c) => {
          target.parts.push(typeof c === "string" ? c : (c && c.parts ? c.parts.join("") : "?"));
          return proxy;
        };
      }
      return () => proxy;
    },
  });
  return proxy;
};
const div = make;
const h_flex = make;
`;

const source = readFileSync(new URL("../defaults/mods/win98/kit.js", import.meta.url), "utf8");
const code = source
  .slice(source.indexOf("// ---- text"), source.indexOf("// ---- bevels"))
  .replace(/^export (const|function|class)\s/gm, "$1 ")
  .replace(/^export \{[^}]*\};?\s*$/gm, "");

const makeKit = (locale: Record<string, string>) => {
  const translate = (key: string, args?: Record<string, string>) => {
    const raw = locale[key];
    if (raw === undefined) return key;
    return raw.replace(/\{(\w+)\}/g, (_w, name) => (args && args[name] !== undefined ? String(args[name]) : _w));
  };
  const kit = new Function("translate", stub + code + "\nreturn { label, tr, menuAccessMatches, statusLabel };")(translate) as {
    label: (text: string, options?: { raw?: boolean; noAccess?: boolean }) => { parts: string[] };
    tr: (key: string, fallback: string, args?: Record<string, string>) => string;
    menuAccessMatches: (item: { label?: string; noAccess?: boolean; access?: string }, key: string) => boolean;
    statusLabel: (status: string | null) => string;
  };
  return kit;
};

// Every built-in label: the key it is looked up by, and the English text.
const CASES: [string, string][] = [
  ["win98.menu_contents", "&Contents"],
  ["win98.about_mines_menu", "&About Mines..."],
  ["win98.shut_down_menu", "Sh&ut Down..."],
  ["win98.beginner", "&Beginner"],
  ["win98.intermediate", "&Intermediate"],
  ["win98.expert", "&Expert"],
  ["win98.control_panel_menu", "&Control Panel"],
  ["win98.agents_menu", "&Agents..."],
  ["win98.game", "&Game"],
  ["win98.help", "&Help"],
  ["win98.programs", "&Programs"],
  ["win98.spaces", "&Spaces"],
  ["win98.find", "&Find"],
  ["win98.layouts", "&Layouts"],
  ["win98.taskbar_start_menu", "&Taskbar & Start Menu..."],
  ["win98.commands", "&Commands..."],
  ["win98.display", "&Display..."],
  ["win98.delete", "&Delete"],
  ["win98.empty", "(Empty)"],
  ["win98.entire_network", "Entire Network"],
  ["win98.control_panel", "Control Panel"],
  ["win98.printers", "Printers"],
  ["win98.this_computer", "This computer"],
  ["win98.ok", "OK"],
  ["win98.cancel", "Cancel"],
  ["win98.apply", "&Apply"],
  ["win98.yes", "&Yes"],
  ["win98.no", "&No"],
  ["win98.end_task", "&End Task"],
  ["win98.stand_by", "&Stand by"],
  ["win98.restart", "&Restart"],
  ["win98.restart_in_dos_mode", "Restart in &DOS mode"],
  ["win98.font_size", "Font size:"],
  ["win98.wallpaper", "&Wallpaper:"],
  ["win98.play_sounds_startup_dialogs_games", "Play &sounds (startup, dialogs, games)"],
  ["win98.show_the_office_assistant", "Show the &Office Assistant"],
  ["win98.small_fonts_pixel_perfect", "&Small Fonts (pixel perfect)"],
  ["win98.large_fonts_every_pixel_doubled", "&Large Fonts (every pixel doubled)"],
  ["win98.show_this_screen_each_time_herdr_98_starts", "&Show this screen each time Herdr 98 starts"],
  ["win98.empty_recycle_bin", "&Empty Recycle Bin"],
  ["win98.best_times", "&Best Times..."],
  ["win98.deal", "&Deal"],
  ["win98.undo", "&Undo"],
  ["win98.deck", "&Deck..."],
  ["win98.options", "&Options..."],
  ["win98.exit", "E&xit"],
  ["win98.new", "&New"],
  ["win98.marks", "&Marks (?)"],
  ["win98.color", "&Color"],
  ["win98.sound", "&Sound"],
  ["win98.browse", "&Browse..."],
  ["win98.open", "&Open"],
  ["win98.minimize", "Mi&nimize"],
  ["win98.close", "&Close"],
  ["win98.restore", "&Restore"],
  ["win98.maximize", "Ma&ximize"],
  ["win98.play", "&Play"],
  ["win98.log_off", "&Log Off"],
  ["win98.run", "&Run..."],
  ["win98.mines", "Mines"],
  ["win98.solitaire", "Solitaire"],
  ["win98.start", "Start"],
  ["win98.computer", "Computer:"],
  ["win98.none", "(None)"],
  ["win98.black", "Black"],
  ["win98.navy", "Navy"],
  ["win98.plum", "Plum"],
  ["win98.forest", "Forest"],
  ["win98.clouds", "Clouds"],
];

test("Win98 的标签显示的就是 locale 的文案", () => {
  const problems: string[] = [];
  for (const [name, locale] of [["en", en], ["zh", zh]] as const) {
    const kit = makeKit(locale);
    for (const [key, fallback] of CASES) {
      // The menu item holds the locale's text; `label()` must show it as it is.
      const translated = kit.tr(key, fallback);
      const shown = kit.label(translated).parts.join("").replace(/&/g, "");
      // `accessKey()` splits the access key into its own underlined element:
      // the text is the same, the `&` marker is not shown.
      const wanted = translated.replace(/&/g, "");
      if (shown !== wanted) problems.push(`${name}: ${key} shows ${JSON.stringify(shown)}, wanted ${JSON.stringify(wanted)}`);
    }
  }
  expect(problems).toEqual([]);
});

test("Win98 的原始标签保留用户名称里的 &", () => {
  const kit = makeKit(en);
  expect(kit.label("R&D", { raw: true, noAccess: true }).parts.join("")).toBe("R&D");
  expect(kit.label("&File", { raw: true, noAccess: true }).parts.join("")).toBe("&File");
});

test("Win98 的菜单访问键来自译文，原始名称只使用显式编号", () => {
  const kit = makeKit(zh);
  const english = makeKit(en);
  expect(kit.menuAccessMatches({ label: kit.tr("win98.control_panel_menu", "&Control Panel") }, "c")).toBe(true);
  expect(kit.menuAccessMatches({ label: kit.tr("win98.agents_menu", "&Agents...") }, "a")).toBe(true);
  expect(english.menuAccessMatches({ label: english.tr("win98.taskbar_start_menu", "&Taskbar & Start Menu...") }, "t")).toBe(true);
  expect(kit.menuAccessMatches({ label: "R&D", noAccess: true }, "d")).toBe(false);
  expect(kit.menuAccessMatches({ label: "R&D", noAccess: true, access: "3" }, "3")).toBe(true);
});

test("Win98 的 Agent 状态跟随界面语言", () => {
  const chinese = makeKit(zh);
  expect(["working", "blocked", "done", "idle"].map((status) => chinese.statusLabel(status))).toEqual(["工作中", "需要你", "已完成", "空闲"]);
  expect(chinese.statusLabel(null)).toBe("");
});
