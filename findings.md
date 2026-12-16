# 发现与决策 — 第七轮复核（独立复核，不采信前六轮结论）

## 需求

- 检查当前分支与上游最新 `master` 的全部差异。
- 检查本地修改是否造成行为破坏。
- 检查简体中文翻译质量与缺失。
- 全部修复优化。

## 上游差异概况

- 上游 `upstream/master` = `3b155aa`，本地 HEAD = `1e538cc`，本地领先 38 个提交。
- `git rev-list --left-right --count upstream/master...HEAD` = `0  38`：上游无新提交。

## 本轮基线测试

| 测试 | 结果 |
|------|------|
| Bun 全量（17 文件） | 287 通过 / 0 失败 |
| Rust `herdr-app --bins` | 690 通过 / 0 失败 / 2 忽略 |
| Rust `api_lock` | 2 通过 |
| `bun scripts/docs.ts check` | 通过 |
| `cargo build --locked` | 通过 |
| `cargo test -p herdr-app`（集成） | `kitchen_sink` 失败——上游已知的 Windows `Buffer` 缺陷，改动前同样失败 |

## 独立审查方法（不复用既有门禁）

- 自写 Python 扫描器，独立列出 Rust 与 JS 的「上屏点」漏翻。
- 自写脚本逐条比对 904 处 `tr(key, fallback)` 的 fallback 与 en-US 是否逐字相同。
- 自写脚本比对所有 locale 占位符与调用方实际传入的参数。
- 自写脚本查「同英文不同译文」「同中文不同英文」的键冲突。
- 自写脚本从 `defaults/keys.json` 与 `defaults/keys.macos.json` 反推按键绑定表需要的键。
- 端到端跑 `herdr-app check` 验证命名空间导入与具名导入的差别。

## 结论

### 行为破坏

**B1（协议，破坏性）**：`mirror_sync.rs` 的 `Outcome::Undecodable` 用界面文案
（`tr("window.cannot_read_layout")` 等）。`require_document()` 把 `slot.error`
直接放进 `{"error": "..."}` 回给 Agent，切换界面语言后 Agent 读到的文本就变了。
上一轮修好的 `PROTOCOL_*` 常量只覆盖了 `self.fail(...)`，这三条漏了。

**B2（协议，破坏性）**：`window.rs` 里机器状态的 `reason` 同样用界面文案
（`tr("window.machine_needs_update")` 等），经 `slot.connection()` 进 `slot.error`，
再进 `{"error": "..."}`。

**B3（翻译缺失）**：`keys.macos.json` 里的 5 条命令没有 `help.action.*` 键，
按键绑定表在中文下显示「app quit」「app hide」「window minimize」
「terminal select all」。

**B4（门禁缺口）**：上一轮的门禁只查带参数的命令、只扫 `keys.json`，
上面 5 条 macOS 命令全部漏过。

### 翻译质量

其余部分经逐条核对没有发现问题：

- 904 处 `tr()` 的 fallback 与 en-US 逐字相同（含 `&` 访问键与省略号）。
- 所有占位符调用方都传齐，无遗漏、无多余。
- `settings.system`（「跟随系统」）与 `settings.notification_system`（「系统」）已拆开。
- `win98.rename` 中文用 `…`、英文原文用 `...`，是本地化的正确写法。
- `win98.contents` 英文全大写是 Win98 帮助窗标题，zh「目录」正确。
- `group.Agent` / `group.Mod` 中文保留英文是产品术语，正确。
- `layout.option.main.pane_gaps.choice.{4,8,12}` 没有键是对的——它们的标签是数字。
- 7 条 zh == en 的键（`common.esc`、`group.Agent`、`group.Mod`、`menu.macos_herdr`、
  `settings.option_alt`、`settings.wsl`、`settings.windows`）都是专有名词，正确。

### 与上游的行为差异

除 i18n 相关改动外，Rust 侧与上游只有字符串替换，没有行为改动。
JS 侧逐行审阅了 `defaults/` 的 diff，确认只有 `tr()` 包装与 `raw: true` 标记。

## 修复

- B1/B2：新增 5 条 `PROTOCOL_*` 英文常量，两条路都改回常量；随之删除 6 条失效的
  locale 键与 `machine_state()`。
- B3：补 5 条 `help.action.*`（en + zh）。
- B4：门禁新增「命令名本身要有键」的用例，两个 keys 文件都扫。
