# 任务计划：上游差异复核 + 简体中文翻译修复（第五轮独立复核）

## 目标

第五轮独立复核本地分支与上游 `master` 的差异，检查本地改动是否造成行为破坏，
检查简体中文翻译的质量与缺失，全部修复优化。

## 当前状态

完成。

## 各阶段

### 阶段 1：上游差异复核
- [x] `git fetch upstream`：上游仍是 `3b155aa`，无新提交，本地领先 37
- [x] 审阅 `git diff upstream/master..master`（105 文件，+5651 / −1137）
- [x] 确认 `crates/`、`vendor/`、`Cargo.toml`、`Cargo.lock` 与上游一致
- **状态：** complete

### 阶段 2：基线测试
- [x] Bun 全量（16 文件）：282 通过 / 0 失败
- [x] Rust `herdr-app --bins`：689 通过 / 0 失败 / 2 忽略
- **状态：** complete

### 阶段 3：独立审查发现

#### Bug F1（破坏性，macOS）：窗口菜单名被翻译，macOS 原生窗口菜单丢失
`src/macos.rs` 的 `Menu::new(tr("menu.macos_window"))`。macOS 平台按**字面量
`"Window"`** 认这个菜单（`vendor/gpui-pre-macos/src/platform.rs:301`
`if menu_config.name == "Window" { ... setWindowsMenu: }`）。中文下名字变成「窗口」，
`setWindowsMenu:` 不再被调用，macOS 的「窗口」菜单（最小化/缩放/窗口列表）整个消失。
上游特意保留字面量（`src/macos.rs:117` `Menu::new("Window")`）。

#### Bug F2（翻译回归，Win98）：已翻译的文案被查了第二次
Win98 的菜单项 `label:` 存的是 locale 的文本，`menu.js` 再调 `label(it.label)`，
`kit.js` 按英文原文归一出一个**别的**键，那个键的文案就把原文换掉了：
- `&Contents` → 键 `win98.contents` → 显示 `CONTENTS`（丢了 `&`）
- `Sh&ut Down...` → 键 `win98.shut_down` → 显示 `Sh&ut Down`（丢了 `...`）
- `&About Mines...` → 键 `win98.about_mines` → 显示 `About Mines`
- `&Agents...` → 键 `win98.agents` → 显示 `Agents`

#### Bug F3（翻译缺失，Win98）：一批按钮与菜单项仍是硬编码英文
`dialog.js`：`OK` `Cancel` `&Apply` `&Browse...` `&Help` `&Yes` `&No` `&End Task`
`Sh&ut Down` `&Stand by` `&Restart` `Restart in &DOS mode` `Font size:`
`&Wallpaper:` `Play &sounds…` `Show the &Office Assistant` `&Small Fonts…`
`&Large Fonts…` `&Show this screen…` `&Empty Recycle Bin` `Control Panel`
`Entire Network` `This computer` `Printers` `Computer:` `(None)` `Black` `Navy`
`Plum` `Forest` `Clouds`。
`taskbar.js`：`&Programs` `&Spaces` `&Find` `&Layouts` `&Taskbar & Start Menu...`
`&Commands...` `&Display...` `&Help` `(Empty)` `Mines` `Solitaire` `Start`。
`mines.js` / `sol.js`：`&New` `&Marks (?)` `&Color` `&Sound` `&Best Times...`
`E&xit` `&Game` `&Deal` `&Undo` `&Deck...` `&Options...` `&Contents`
`&About Solitaire...` `OK` `Cancel` `Minimize` `Close`。
`window.js`：`Minimize` `Restore` `Maximize` `Close`。
`desktop.js`：`&Open` `&Delete`。

#### Bug F4（翻译回归，Rust）：协议错误被翻译，Agent 读到的东西随语言变
`src/window.rs` 里 8 处 `self.fail(tr(...))` 与 `require_document` 的 `Err(...)`。
`self.fail` 的内容进 `{"error": "..."}` 返回给 Agent（`defaults/AGENTS.md:939`
写明那是协议）。翻译协议内容等于改了 Agent 读到的语义，也让 `herdr-app do`
的错误输出随界面语言变。设计文档也写了「协议字段……保留其原文形式」。

#### Bug F5（翻译缺失，JS）：设置页隐私页的时间戳不跟随语言
`defaults/frame/settings/pages/privacy.js` 的 `new Date(...).toLocaleString()`
在 QuickJS 里没有 Intl，永远按 en-US 输出。

- **状态：** complete

### 阶段 4：修复
- [x] **F1**：`menu.macos_window` 保留字面量 `"Window"`，不走翻译；删掉该键
- [x] **F2**：`kit.js` 的 `tr()` 记下自己产出过的文本，`label()` 见到就直���显示
- [x] **F3**：给全部硬编码英文接上翻译键（复用已有键，未新增重复条目）
- [x] **F4**：协议错误串回到英文；`PROTOCOL_` 常量说明它是协议
- [x] **F5**：隐私页自己按本地写法格式化时间

### 阶段 5：新增门禁（红绿验证）
- [x] `scripts/win98-locales.test.ts` 新增两条：
  - 「Win98 的标签不会在翻译之后再查一次」
  - 「Win98 的标签的英文原文与 locale 一致」
  并把标签的取法补全（菜单项、`item()`、`go:`、`label:`）
- [x] `scripts/win98-label.test.ts`：跑 kit.js 真正的查找逻辑，逐条断言
  每个标签显示的就是 locale 的文案（新增文件）
- [x] Rust：`the_window_menu_keeps_its_name_in_every_language`
- [x] Rust：漏翻扫描认得协议串（`self.fail(` / `PROTOCOL_`）
- **红绿验证：** 去掉 `TRANSLATED` 守卫 → 4 条标签变；翻译 `menu.macos_window`
  → 窗口菜单测试变红；改一条 locale 英文 → 门禁变红

### 阶段 6：验证与交付
- [x] Bun 全量：285 通过 / 0 失败（基线 282，+3）
- [x] Rust `herdr-app --bins`：690 通过 / 0 失败 / 2 忽略（基线 689，+1）
- [x] Rust `api_lock`：2 通过
- [x] `bun scripts/docs.ts check`：通过
- [x] `cargo build --locked`：通过
- **状态：** complete

## 关键决策

### F1：macOS 的窗口菜单名不能翻译

macOS 平台按字面量 `"Window"` 认这个菜单。要么保留英文名，要么改平台层。
改平台层是第三方 vendor 代码（`vendor/gpui-pre-macos`），本仓库不改 vendor，
所以保留 `"Window"`。代价是中文界面里这一项仍是英文——macOS 系统菜单的惯例
（系统会自己往里加「最小化」「缩放」等本地化项），可接受。

### F2：已翻译的文案不再查第二次

`kit.js` 的 `tr()` 把产出过的文本记在一个 `Set` 里；`label()` 见到这个集合里的
文本就直接显示，不再按英文原文归一。集合有上限（4096），不会无限增长。

### F4：协议错误保持英文

`self.fail()` 的串同时出现在两处：人的界面（toast 标题已翻译）与 Agent 的协议
（`{"error": "..."}`）。翻译协议内容会改变 Agent 读到的语义，也会让
`herdr-app do` 的错误输出随界面语言变。保留英文。
