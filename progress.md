# 进度日志

## 会话：上游差异复核 + 翻译质量与缺失修复（第七轮独立复核）

### 当前状态
- **阶段：** 4 - 验证与交付（完成）
- **开始时间：** 当前会话

### 已执行操作
- 刷新 `upstream/master`（`3b155aa`）：`git rev-list --left-right --count upstream/master...HEAD` = `0 38`，
  上游无新提交，本地 38 个提交全是中文集成。
- 基线测试：Bun 287 通过；Rust `herdr-app --bins` 690 通过 / 0 失败；`api_lock` 2 通过；
  `bun scripts/docs.ts check` 通过；`cargo build --locked` 通过。
- `cargo test -p herdr-app`（含集成测试）：只有 `kitchen_sink` 失败。用 `git stash` 在改动前的
  基线上复现了同一个失败（`incomplete deflate stream`），确认是上游已知的 Windows `Buffer`
  缺陷，与本次改动无关。
- 独立审查（不复用既有门禁）：
  - 自写扫描器独立列出 Rust 与 JS 的「上屏点」漏翻（只剩产品名与颜色等合理项）。
  - 逐条比对 904 处 `tr(key, fallback)` 的 fallback 与 en-US 是否逐字相同：全部一致。
  - 逐条比对所有 locale 占位符与调用方实际传入的参数：全部传齐。
  - 查「同英文不同译文」「同中文不同英文」的键冲突：只剩同义不同措辞的合理情况。
  - 从两个 keys 文件反推按键绑定表需要的键，发现 5 条 macOS 命令没有名字。
  - 端到端跑 `herdr-app check`：命名空间导入可用，具名导入缺导出时是链接错误。
  - 端到端跑 `herdr-app feedback`：`locale: zh-CN` 显示中文，`en-US` 显示英文。

### 本轮修复

**Bug B1（破坏性，协议）**：布局读取失败的原因被翻译后回给 Agent。
`mirror_sync.rs` 的 `Outcome::Undecodable` 用界面文案，`require_document()` 把
`slot.error` 放进 `{"error": "..."}`。切换界面语言后 Agent 读到的文本就变了。
改回英文常量 `PROTOCOL_CANNOT_READ_LAYOUT` / `PROTOCOL_LAYOUT_NO_VERSION` /
`PROTOCOL_LAYOUT_WRITE_NO_VERSION`。

**Bug B2（破坏性，协议）**：机器需要更新/登录的原因同样被翻译后回给 Agent。
`window.rs` 里 `slot.connection(..., reason)` 的 `reason` 来自
`tr("window.machine_needs_update")` 等，改回英文常量
`PROTOCOL_MACHINE_NEEDS_UPDATE` / `PROTOCOL_MACHINE_NEEDS_LOGIN`。
界面上的状态仍由侧栏与欢迎页自己翻译。

**Bug B3（翻译缺失）**：按键绑定表里 macOS 独有的 5 条命令显示英文：
「app quit」「app hide」「app hide others」「window minimize」「terminal select all」。
补上 `help.action.app.quit` / `app.hide` / `app.hide_others` /
`window.minimize` / `terminal.select_all`（en + zh）。

**门禁 B4**：上一轮的门禁只查带参数的命令、只扫 `keys.json`。
新增一条「命令名本身要有键」，两个 keys 文件都扫。

**清理**：随之失效的 6 条 locale 键（`window.machine_*`、`window.cannot_read_layout`、
`window.layout_*_no_version`）与 `machine_state()` 一并删除。

### 验证结果
- Bun 全量：288 通过 / 0 失败（基线 287，+1）
- Rust `herdr-app --bins`：690 通过 / 0 失败 / 2 忽略
- Rust `i18n::` 连跑 5 轮：11 通过 / 0 失败
- Rust `api_lock`：2 通过
- `bun scripts/docs.ts check`：通过
- `cargo build --locked`：通过
- 端到端：`herdr-app feedback` 在 `locale: zh-CN` 下显示中文、`en-US` 下显示英文
- 端到端：`herdr-app check` 验证命名空间导入可用、具名导入缺导出时是链接错误
- CHANGELOG / lessons / task_plan / findings 更新

### 已知未修（非本仓库问题）
- `kitchen_sink` 在 Windows 上失败：mod 引擎里 `Buffer`/TypedArray 的字节到 Rust 时会变空，
  `deflateSync` 压的是空数据。根因在 vendored `llrt_utils` 的 `ObjectBytes` 路径，
  用户可见影响为零（应用自身不使用 `zlib`/`buffer`）。
