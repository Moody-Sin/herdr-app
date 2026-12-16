# 任务计划：上游差异复核 + 简体中文翻译修复（第七轮独立复核）

## 目标

第七轮独立复核本地分支与上游 `master` 的差异，检查本地改动是否造成行为破坏，
检查简体中文翻译的质量与缺失，全部修复优化。

## 当前状态

完成。

## 阶段 1：上游差异复核

- [x] `git fetch upstream`：上游仍是 `3b155aa`，无新提交；本地领先 38
- [x] 基线：Bun 287 通过 / 0 失败；Rust `herdr-app --bins` 690 通过 / 0 失败 / 2 忽略
- [x] `cargo build --locked` 通过；`bun scripts/docs.ts check` 通过；`api_lock` 2 通过
- [x] `cargo test -p herdr-app`：仅 `kitchen_sink` 失败，原因是上游已知的 Windows
      `Buffer`/TypedArray → Rust 空字节缺陷（`incomplete deflate stream`，见 lessons.md）。
      已用 `git stash` 在改动前的基线上复现同一个失败，确认与本次改动无关。

## 阶段 2：独立审查发现

### B1（破坏性，协议）：布局读取失败的原因被翻译后回给 Agent
`src/mirror_sync.rs` 的 `Outcome::Undecodable(...)` 用 `tr("window.cannot_read_layout")`
等界面文案；`src/window.rs` 的 `require_document()` 把 `slot.error` 直接放进
`{"error": "..."}` 回给 Agent。切换界面语言后，Agent 读到的错误文本会变。
上一轮修好的 `PROTOCOL_*` 常量只覆盖了 `self.fail(...)` 那条路，这三条漏了。

### B2（破坏性，协议）：机器连接失败的原因被翻译后回给 Agent
`src/window.rs` 里 `slot.connection(..., reason)` 的 `reason` 来自
`tr("window.machine_needs_update")` 等界面文案，随后 `require_document()` 把它
放进 `{"error": "..."}`。同一问题。

### B3（翻译缺失）：按键绑定表里 5 条 macOS 命令没有自己的名字
`defaults/keys.macos.json` 绑定了 `app.quit` / `app.hide` / `app.hide_others` /
`window.minimize` / `terminal.select_all`，但 `help.action.*` 里没有对应的键。
按键绑定表在中文下显示「app quit」「app hide」「window minimize」
「terminal select all」——命令名本身是英文。
（上一轮只补了带参数的命令，漏了「命令名本身不在键表里」这一类。）

### B4（门禁缺口）：门禁只查「带参数的命令」，不查「命令名本身没有键」
`scripts/locales.test.ts` 上一轮新增的用例只覆盖 `name:arg` 形式，
`app.quit` 这种没有参数的命令漏了过去；而且只扫了 `keys.json`，
没扫 `keys.macos.json`。

### 复核后撤销的怀疑项（当前实现是对的）
- `settings.system`（「跟随系统」）与 `settings.notification_system`（「系统」）：
  上一轮已拆开，现在是对的。
- `win98.rename` 的省略号：中文用 `…` 而英文原文是 `...`，这是正确的本地化写法。
- `win98.contents` 英文全大写 `CONTENTS`：Win98 帮助窗口的标题，zh 是「目录」，对的。
- `group.Agent` / `group.Mod` 中文仍是英文：产品术语，保留是对的。
- 904 处 `tr(key, fallback)` 的 fallback 与 en-US 逐字相同；全部占位符都传齐；
  `layout.option.main.pane_gaps.choice.{4,8,12}` 缺键是对的——它们的标签是数字。

## 阶段 3：修复

- [x] **B1**：`mirror_sync.rs` 的三条 `Undecodable` 改回英文常量
      （`PROTOCOL_CANNOT_READ_LAYOUT` / `PROTOCOL_LAYOUT_NO_VERSION` /
      `PROTOCOL_LAYOUT_WRITE_NO_VERSION`）
- [x] **B2**：`window.rs` 的机器 `reason` 改回英文
      （`PROTOCOL_MACHINE_NEEDS_UPDATE` / `PROTOCOL_MACHINE_NEEDS_LOGIN` / `is {state}`）；
      界面上的状态仍由侧栏与欢迎页自己翻译
- [x] **B3**：补 5 条 `help.action.*` 键（en + zh）
- [x] **B4**：门禁新增「命令名本身要有键」的用例，两个 keys 文件都扫
- [x] 清理：随之失效的 6 条 locale 键与 `machine_state()` 一并删除

## 阶段 4：验证与交付

- [x] Bun 全量：288 通过 / 0 失败（基线 287，+1）
- [x] Rust `herdr-app --bins`：690 通过 / 0 失败 / 2 忽略
- [x] Rust `api_lock`：2 通过
- [x] `bun scripts/docs.ts check`：通过
- [x] `cargo build --locked`：通过
- [x] 端到端：`herdr-app feedback` 在 `locale: zh-CN` 下显示中文、`en-US` 下显示英文
- [x] 端到端：`herdr-app check` 验证命名空间导入可用、具名导入缺导出时是链接错误
- [x] CHANGELOG / lessons 更新

## 关键决策

### 协议里的文本走常量，不走翻译
凡是进 `{"error": "..."}` 的文本都保持英文：`self.fail(...)` 之外，
`require_document()` 回的两条路（布局读取失败、机器状态）也要走常量。
界面上的同一信息（toast 标题、侧栏状态、欢迎页）另用翻译键。

### 门禁扫两个 keys 文件
`defaults/keys.json` 与 `defaults/keys.macos.json` 绑定的命令不同：
macOS 独有的 `app.quit` / `app.hide` / `app.hide_others` / `window.minimize` /
`terminal.select_all` 只在后者里。只扫一个文件就会漏。
