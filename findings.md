# 发现与决策 — 第五轮复核（独立复核，不采信前四轮结论）

## 需求

- 检查当前分支与上游最新 `master` 的全部差异。
- 检查本地修改是否造成行为破坏。
- 检查简体中文翻译质量与缺失。
- 全部修复优化。

## 上游差异概况

- 上游 `upstream/master` = `3b155aa`，本地 `master` = `cb8168b`，本地领先 37 个提交。
- `git rev-list --left-right --count upstream/master...master` = `0  37`：上游无新提交。
- 差异规模：`git diff --stat upstream/master..master` = 105 文件，+5651 / −1137。

## 本轮基线测试

| 测试 | 结果 |
|------|------|
| Bun 全量（16 文件） | 282 通过 / 0 失败 |
| Rust `herdr-app --bins` | 689 通过 / 0 失败 / 2 忽略 |

## 本轮发现的问题

### A. 破坏性 Bug

#### A1. macOS 的「窗口」菜单整个消失

`src/macos.rs` 用了 `Menu::new(tr("menu.macos_window"))`。macOS 平台按**字面量
`"Window"`** 认这个菜单（`vendor/gpui-pre-macos/src/platform.rs:301`
`if menu_config.name == "Window" { ... setWindowsMenu: }`）。中文下名字是「窗口」，
`setWindowsMenu:` 不再被调用，macOS 原生的窗口菜单（最小化、缩放、窗口列表）就没了。
上游特意保留字面量。

修法：菜单名保留 `"Window"`，删掉 `menu.macos_window` 键。

#### A2. Agent 读到的协议内容随界面语言变

`src/window.rs` 里 8 处 `self.fail(tr(...))` 与 `require_document` 的 `Err(...)`。
`self.fail` 的内容进 `{"error": "..."}` 返回给 Agent（`defaults/AGENTS.md:939`
写明那是协议）。翻译协议内容等于改了 Agent 读到的语义。

修法：协议串回到英文（`PROTOCOL_` 常量说明它是协议），人的界面（toast 标题）
照常翻译。漏翻扫描认得这类地方。

### B. 翻译回归

#### B1. 已翻译的文案被查了第二次

Win98 的菜单项 `label:` 存的是 locale 的文本，`menu.js` 再调 `label(it.label)`，
`kit.js` 按英文原文归一出一个**别的**键，那个键的文案就把原文换掉了：

| 原文 | 显示 |
|------|------|
| `&Contents` | `CONTENTS` |
| `Sh&ut Down...` | `Sh&ut Down` |
| `&About Mines...` | `About Mines` |
| `&Agents...` | `Agents` |

修法：`kit.js` 的 `tr()` 记下自己产出过的文本，`label()` 见到就显示。

#### B2. locale 里那条英文与源码里的字面量不一致

`win98.beginner` / `win98.intermediate` / `win98.expert` 的英文没有 `&`，源码里的
原文有（`&Beginner` 等）：中文界面里少了访问键。`win98.contents` 的英文是
`CONTENTS`，源码里的原文是 `&Contents`（那条是标题，没有访问键，另用一个键）。

修法：locale 里的英文与源码里的字面量逐字相同。

### C. 翻译缺失

- Win98 里一批按钮与菜单项仍是硬编码英文（约 50 处，见 CHANGELOG）。
- `defaults/frame/settings/pages/privacy.js` 的 `toLocaleString()`：QuickJS 没有
  Intl，永远按 en-US 输出。

## 本轮验证结果

| 测试 | 结果 |
|------|------|
| Bun 全量（17 文件） | 285 通过 / 0 失败 |
| Rust `herdr-app --bins` | 690 通过 / 0 失败 / 2 忽略 |
| Rust `api_lock` | 2 通过 |
| `bun scripts/docs.ts check` | 通过 |
| `cargo build --locked` | 通过 |

红绿验证：去掉 `TRANSLATED` 守卫 → 4 条标签变；翻译 `menu.macos_window` →
窗口菜单测试变红；改一条 locale 英文 → 门禁变红。

## 翻译审查结论

- 键集：en 1051 / zh 1050（差 `english.only`，故意）；占位符全一致。
- 同英文不同译文逐条核对，语义均正确。
- 独立扫描（不复用门禁）Rust 与 JS 的上屏点：除本轮修的几处外无漏翻；
  JS 侧剩下的都是产品名、颜色或协议串（`Herdr 98`、`#ffffff`、`user@host`）。
- 新增两条门禁：`scripts/win98-label.test.ts` 跑 kit.js 真正的查找逻辑，
  逐条断言每个标签显示的就是 locale 的文案；`scripts/win98-locales.test.ts`
  多查「不会在翻译之后再查一次」与「英文原文与 locale 一致」。
