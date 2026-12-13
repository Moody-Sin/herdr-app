# 进度日志

## 会话：上游差异复核 + 翻译质量与缺失修复

### 当前状态
- **阶段：** 6 - 验证与交付
- **开始时间：** 当前会话

### 已执行操作
- 刷新 `upstream/master`（`3b155aa`）：`git rev-list --count master..upstream/master` = 0，
  上游无新提交，本地 33 个提交全是中文集成。
- 审阅 `git diff upstream/master..master`（103 文件）：`src/`（i18n、settings、window、setup、
  feedback、mods、terminal、wsl、macos）、`defaults/`（各界面 `tr()` 包装）、
  `scripts/`（翻译门禁测试）、`api/`（`translate` 声明，已同步 `api/released/`）。
- 基线测试：Bun 280 通过；Rust `herdr-app` 679 通过 / 1 失败。
  - `window::tests::mods_post_system_notifications` 单独重跑通过 → 并行调度竞争，
    与本地化无关。
  - `kitchen_sink` 报 `incomplete deflate stream`：`git stash` 对照确认基线同样失败，
    是上游 Windows QuickJS 的 zlib 限制。
- 翻译审查：
  - 键集：英文 1041 / 中文 1040（差 `english.only`，故意）。
  - 占位符：`src/i18n.rs` 与 `scripts/locales.test.ts` 两处门禁都过。
  - 同英文不同译文：找出 `settings.appearance`/`welcome.appearance`、
    `settings.off`/`settings.mode_off`、`settings.available`/`settings.version_available`
    三组语义漂移。
  - 扫描所有内置 JS 的「上屏点」（`.child()` / `.tooltip()` / `placeholder:` / `title:` /
    `text:` / `label:` / Win98 的 `label()`/`btn()`），找出漏翻与键名当文案两处。

### 本轮修复

**破坏性 Bug**
1. `settings.system` 同时当「外观」的配色模式（中文「跟随系统」）和「提醒」的
   通知位置（应是「系统」）。新增 `settings.notification_system`（中文「系统」）。
2. 欢迎页的 `APPEARANCES` 改成 `[null, "settings.system", "system"]` 后，`segment()`
   把第二项当 label 渲染，中文界面显示 `settings.system` / `settings.light` /
   `settings.dark`。改为 `[value, key, English回落, 元素id]`，渲染时翻译。
3. `settings/appearance` 的中文「外观模式」与 `settings.look` 的「外观」重复，
   且「外观模式」与 welcome 页的同名项撞车。统一为「配色」。

**漏翻译（12 处）**
- `mods/sheet-side/main.js`：侧栏底部「这台电脑」、设置按钮 tooltip「设置」、
  「新建空间」按钮 tooltip、「N 个需要你」计数。
- `mods/spaces/main.js`：「Couldn't connect.」
- `settings/pages/herd.js`：各设备的状态（已连接 / 在线 / 正在连接 / 需要更新 /
  需要登录 / 休眠 / 不可用 / 正在重新连接）。
- `mods/win98/taskbar.js`：托盘里 Agent 状态提示。

**译文质量（9 条）**
- 「已发布」→「可用」：`settings.available`、`settings.version_available`、
  `settings.core_version_available`、`window.app_available_label`、
  `window.app_and_core_available`、`window.core_available_label`、
  `window.app_ready_core_available`（更新页那行旁边是「下载」按钮）。
- 「外观模式」→「配色」：`settings.appearance`、`welcome.appearance`。
- 「关」→「关闭」、「开」→「开启」：`settings.off` / `settings.on`。
- 补回 Herdr 98 属性窗口里被中文合并掉的双空格对齐。

**统一写法**
- 欢迎页的 45 处 `translate("key")` 统一成 `tr("key", "English")`，删掉
  `prompt()` / `panelText()` 两个重复助手。

### 新增守门测试

- `the_welcome_page_renders_in_simplified_chinese`：断言中文文案在、**键名不在**。
  经红绿验证（去掉映射后确实失败）。
- `the_palette_renders_in_simplified_chinese`：断言占位符已被填上。
- `the_sidebar_renders_in_simplified_chinese`：断言侧栏自己的文案是中文。
- 提醒页断言补「不能出现『跟随系统』」——原来只断言「有『系统』」，
  而「系统」是「跟随系统」的子串，被蒙混过去。

### 测试结果

| 测试 | 预期 | 实际 | 状态 |
|------|------|------|------|
| Bun 全量（16 文件） | 全部通过 | 280 通过 / 0 失败 / 3292 断言 | 通过 |
| Rust `herdr-app`（bin + 集成） | 全部通过 | 683 通过 / 0 失败 / 2 忽略 | 通过 |
| 翻译专项（3 文件） | 全部通过 | 11 通过 / 0 失败 | 通过 |
| Rust `herdr-shell` | 与基线一致 | 707 通过 / 19 失败 | 与基线同一批（基线 20 失败） |
| kitchen_sink | 通过 | `incomplete deflate stream` | 失败（上游 Windows QuickJS zlib 限制，`git stash` 对照确认） |
| `git diff --check` | 无空白错误 | 无 | 通过 |

### 最终状态
- 上游无新提交，本地基线已是最新；未合并、未提交、未推送。
- 工作区改动：`src/mods/render_tests.rs`、4 个界面文件、2 个语言资源、
  CHANGELOG、lessons.md、findings.md、task_plan.md、progress.md。

### 错误
| 错误 | 解决方案 |
|------|---------|
| Python 批量替换后 `sed` 未生效 | 改用 Python 读写，并 `grep` 复核结果 |
| 误判 `palette` 的 `label()` 不填占位符 | 渲染测试打印出真实树，发现宿主已在 `translate` 里填好，撤回该改动 |
| `git stash` 对照时后台 cargo 仍在编译 | 等编译结束再 `stash pop`，无冲突 |
