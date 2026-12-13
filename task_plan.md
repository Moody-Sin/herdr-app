# 任务计划：上游差异复核 + 简体中文翻译修复（第四轮独立复核）

## 目标

第四轮独立复核本地分支与上游 `master` 的差异，检查本地改动是否造成行为破坏，
检查简体中文翻译的质量与缺失，全部修复优化。

## 当前状态

完成。

## 各阶段

### 阶段 1：上游差异复核
- [x] `git fetch upstream`：上游 `3b155aa` 无新提交，本地领先 36
- [x] 审阅 `git diff upstream/master..master`（106 文件）
- [x] 确认 `crates/`、`vendor/`、`Cargo.toml`、`Cargo.lock` 与上游**完全一致**
      （herdr-shell / kitchen_sink 的 Windows 失败是上游已知缺陷，非本地引入）
- **状态：** complete

### 阶段 2：基线测试
- [x] Bun 全量（16 文件）：280 通过 / 0 失败
- [x] Rust `herdr-app --bins`：687 通过 / 0 失败 / 2 忽略
- [x] Rust `api_lock`：2 通过
- **状态：** complete

### 阶段 3：独立审查发现
- [x] **Bug B1（翻译缺失）**：设备状态直接插值英文标识符。
      `src/window.rs` 的 `window.machine_state` 插值 `{state}`，
      `defaults/frame/welcome/main.js` 插值 `(m.state ?? "offline")`，
      `defaults/mods/{spaces,sheet-side/spaces}/main.js` 的 `stateLabel()`
      查不到键时回退成标识符。中文界面里出现「某设备 当前状态：asleep」。
- [x] **Bug B2（翻译回归）**：Win98 的两条菜单项丢了访问键。
      `&Control Panel` 与 `&Agents...` 经 `keyOf()` 归一后都落到
      `win98.control_panel` / `win98.agents`，而这两个键的英文原文没有 `&`，
      于是菜单项既没有下划线，Alt 快捷键也失效；`&Agents...` 还丢了 `...`。
- [x] **Bug B3（翻译回归）**：`win98.shut_down` 的英文是 `Sh&ut down`，
      源码里的字面量是 `Sh&ut Down`，`keyOf()` 归一后大小写不同。
- [x] **Bug B4（行为）**：macOS 菜单栏不随语言重建。切换语言后
      `apply_look` 会发布新 locale，但菜单栏是在语言切换前建的。
- [x] **Bug B5（CI 漂移）**：Bun 测试列表散在三处：`package.json` 的
      `test:scripts`（没有三个翻译测试）、justfile（内联全量）、CI（另跑一次）。
- **状态：** complete

### 阶段 4：修复
- [x] **B1**：新增 `spaces.state_offline` / `state_unreachable` / `state_unknown` /
      `state_online` 四个键；Rust 侧加 `machine_state()`，
      侧栏 / 欢迎页 / 设置 › 你的 Herd 的状态都走键。
- [x] **B2**：Win98 标签可以自己命名键（`kit.js` 的 `keyOfOwn`），
      `&Control Panel` → `win98.control_panel_menu`，`&Agents...` → `win98.agents_menu`。
- [x] **B3**：`win98.shut_down` 的英文改成 `Sh&ut Down`，与字面量一致。
- [x] **B4**：`AppWindow` 记住菜单栏的语言，语言变了就重建（macOS）。
- [x] **B5**：三个翻译测试并进 `package.json` 的 `test:scripts`，
      justfile 与 CI 都调 `bun run test:scripts`。
- **状态：** complete

### 阶段 5：新增门禁（红绿验证）
- [x] `scripts/locales.test.ts`：设备状态不能原样上屏
      （把修复回退成英文后确实报错）。
- [x] `scripts/win98-locales.test.ts`：每个 Win98 标签的英文原文必须与
      它的 locale 条目一致（访问键与省略号不能丢）。
- [x] Rust：`a_machine_state_is_shown_in_the_chosen_language`
- [x] 渲染测试：`a_machine_state_is_shown_in_chinese_not_as_its_identifier`
- **状态：** complete

### 阶段 6：验证与交付
- [x] Bun 全量：282 通过 / 0 失败（基线 280，+2）
- [x] Rust `herdr-app --bins`：689 通过 / 0 失败 / 2 忽略（基线 687，+2）
- [x] Rust `api_lock`：2 通过
- [x] `bun scripts/docs.ts check`：通过
- [x] `cargo build --locked`：通过
- **状态：** complete

## 关键决策

### B1：状态是标识符，不是文案

后端给的状态（`asleep` / `offline` / `needs_login` …）是标识符，插值它就会露出英文。
改法：按状态查翻译键；查不到就退回「未知」而不是原标识符——
后端新增状态时至少不会露出一个英文单词。

### B2：Win98 标签自己命名键

`keyOf()` 按英文原文归一，两个只差访问键的标签（`Agents` 与 `&Agents...`）
会落到同一个键，于是后者丢了 `&` 和 `...`。
改法：`keyOfOwn()` 让标签可以写自己的键名（`win98.agents_menu`），
标签的英文原文回到 locale 里，两条各有各的键。

### B5：bun 测试列表只留一处

上游把列表放在 `package.json` 的 `test:scripts`，CI 与 justfile 都调它。
本地在 justfile 里内联了完整列表，又在 CI 里另跑三个翻译测试 → 三处不同。
改法：三个翻译测试并进 `test:scripts`，justfile 与 CI 都回到 `bun run test:scripts`。
