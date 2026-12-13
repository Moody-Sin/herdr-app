# 发现与决策 — 第二轮复核（独立复核，不采信上一轮结论）

## 需求

- 检查当前分支与上游最新 `master` 的全部差异。
- 检查本地修改是否造成行为破坏。
- 检查简体中文翻译质量与缺失。
- 全部修复优化。

## 上游差异概况

- 上游 `upstream/master` = `3b155aa`，本地 `master` = `4d31a47`，本地领先 34 个提交。
- `git rev-list --left-right --count upstream/master...master` = `0  34`：上游无新提交，本地基线已是最新。
- 差异规模：`git diff --stat upstream/master..master` = 103 文件，+5153 / −1118。

## 本轮基线测试

| 测试 | 结果 |
|------|------|
| Bun 全量（18 文件） | 290 通过 / 0 失败 / 3351 断言 |
| Rust `herdr-app --bins` | 683 通过 / 0 失败 / 2 忽略 |
| Rust `herdr-app --test kitchen_sink` | 1 失败（`incomplete deflate stream`） |

`kitchen_sink` 的失败是上游 Windows QuickJS 的 zlib 限制（`lessons.md` 已记录，
vendored `llrt_utils` 的 `ObjectBytes` 路径），与应用本地化无关。

## 本轮发现的问题

### A. 破坏性 Bug（必须修）

#### A1. `tr()` 在后台线程读到的是默认语言（thread_local）

`src/settings.rs` 的 `CURRENT` 是 `thread_local!`。`src/window.rs` 的 `tr()` 读
`settings::get().locale`，所以**任何不在 UI 线程上调用 `tr()` 的地方，拿到的都是
`Settings::default()` 的语言**（`crate::i18n::default_locale()`），而不是用户选的语言。

已确认走后台线程的调用点：

| 位置 | 线程 | 后果 |
|------|------|------|
| `src/mod_files.rs:142` `write_text` → `write_in_namespace` → `write()` | `std::thread::spawn` | 写入失败（文件被外部改过 / 太大 / 没有父目录）的提示永远英文 |
| `src/mod_files.rs:112` `read_with` → `read()` | `std::thread::spawn` | 读取失败提示永远英文 |
| `src/terminal.rs:903` `cx.background_executor().spawn` → `linux_path_if_active` | 后台执行器 | WSL 路径转换失败提示永远英文 |
| `src/terminal.rs:945` `cx.background_executor().spawn` → `drag_paths::upload_refusal` | 后台执行器 | 「不支持复制文件夹到另一台设备」永远英文 |
| `src/terminal.rs:902-905` `linux_path_if_active` → `wsl::linux_path` → `convert_path_uncached` | 后台执行器 | 同上 |
| `src/mods.rs:1527` `std::thread::spawn` → `linux_path_if_active` | `std::thread::spawn` | 同上 |

`src/feedback.rs` 已经用 `tr_in(locale, ...)` 显式传语言，是这个 bug 的正确写法；
`src/wsl.rs` 的 `tr()` 调用在 `run_wsl_timed`（同步）里，通常在 UI 线程，但
`src/mod_files.rs` 的 `write_in_namespace` 会从后台线程走到 `crate::wsl::write_text`。

修法（最小）：给 `tr()` 一个显式的 locale 变体，后台线程把 locale 传进去。
`settings::get()` 在后台线程读不到用户设置，但 `Person`/`Settings` 可以提前快照。

### B. 漏翻译

#### B1. `settings.appearance` 语义漂移

- `settings.appearance`（英文 "Appearance"，中文"配色"）用在设置 › 外观 的分组标题，
  而 `settings.look`（英文 "Look"，中文"外观"）是侧栏那一项的名字。
  中文里"外观"指 Look，"配色"指 Appearance——但英文界面上 Look/Appearance 是父子关系，
  中文翻成「外观/配色」会让分组标题读成「配色」而它下面其实是「配色模式」这一项。
  → 分组标题应译为「外观」，与 `settings.look` 同义，或改用独立键。

#### B2. 字体选择器的 "Default (JetBrains Mono)" 未翻译

`defaults/frame/settings/pages/look.js:364`：
```js
.when(!q, (el) => el.child(item(`st-fd-${which}`, `Default (${def})`, def, ...)))
```
这是硬编码英文模板，中文界面显示 `Default (JetBrains Mono)`。
`scripts/locale-coverage.test.ts` 扫不到它（用的是模板字符串且带 `${}`）。

#### B3. `palette` 的 "Layout: X" / "Theme: X" 已是模板，但走的是 `label()`

`defaults/frame/palette/main.js:162,171` 用 `label("palette.layout", \`Layout: ${t}\`)`，
`palette.layout` / `palette.theme` 键都在，中文译文是「布局：{name}」「主题：{name}」。
这条没问题，但 `palette.placeholder` 的 `label()` 走的是 `translate(key)` 无 args。
已核对无误。

#### B4. `agents.sort.*` 的 fallback 英文残留

`defaults/mods/agents/main.js:71`：
```js
const sortLabel = (s) => translate(s.label) === s.label ? s.fallback : translate(s.label);
```
键 `agents.sort.priority` / `agents.sort.grouped` 都在，中文译文有。
但 `sortLabel` 在**模块级常量**里被 `SORTS` 引用——`SORTS` 是模块加载时求值的常量数组，
里面存的是键（不是译文），所以切换语言后 `translate` 会重新求值。这一点是对的。
**待复核**：`translate` 是否在每次 render 都重新调用（不是缓存）。

### C. API 兼容性

- `api/herdr.d.ts` 与 `api/released/herdr.d.ts` 内容一致（除 CRLF/LF 行尾差异），
  `translate()` 已加进两处。
- `api/gpui-kit.d.ts` 与 `api/released/gpui-kit.d.ts` 只有行尾差异（LF vs CRLF），
  上游本身就是这样（`cmp` 上游两个文件相同，本地 `api/gpui-kit.d.ts` 是 LF、
  `api/released/gpui-kit.d.ts` 是 CRLF），**上游提交时就有的差异**，不是本地引入的。
  但 `just pre-release` 用 `cmp -s` 比较，会因此失败。需要确认。
- `defaults/herdr.d.ts` 与 `api/herdr.d.ts` 有 2 行注释差异（"Live: a copy that read a key..."），
  上游本身也有这个差异（`defaults` 比 `api/` 新），不是本地引入的。

### D. 翻译质量（措辞）

- `settings.available` = "{version} 可用。"——上一轮从「已发布」改回「可用」，正确。
- `welcome.more_examples_body` 中文是「设置 › 外观 还有更多可以试用…」，英文是
  "Settings › Look has more layouts…"。中文里 Look 已译作「外观」，一致。
- `settings.language` 中文「界面语言」，英文 "Language"。在设置 › 外观 里作为分组行标题，
  「界面语言」更准确，可接受。

### E. 未发现问题的项（已核对）

- Rust 侧「上屏点」扫描：0 处漏翻英文（唯一命中是测试 fixture 里的 `systemNotify` 调用）。
- JS 侧「上屏点」扫描：22 处命中全部是 fallback（`tr(key, "English")` 的第二参）
  或已经是中文的键；`Default (${def})` 是唯一真正的漏翻。
- Win98 静态标签：全部有中文翻译，访问键 `&X` 在中文里写成 `(&X)` 且保持一致。
- 键集一致：英文 1044 / 中文 1043（差 `english.only`，故意）。
- 占位符一致性：两个门禁都过。
