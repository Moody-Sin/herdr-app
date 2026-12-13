# 发现与决策 — 本轮（上游差异复核 + 翻译质量与缺失修复）

## 需求

- 检查当前分支与上游最新 `master` 的全部差异。
- 检查本地修改是否造成行为破坏。
- 检查简体中文翻译质量与缺失。
- 全部修复优化。

## 上游差异概况

- 上游 `upstream/master` = `3b155aa`，本地 `master` = `8dd50b8`。
- `git rev-list --count master..upstream/master` = **0**：上游无新提交，本地基线已是最新。
- 本地领先 33 个提交，主体是中文本地化集成（`src/i18n.rs`、`defaults/locales/`、
  各界面文件的 `tr()` 包装、翻译守门测试）。
- 差异规模：`git diff --stat upstream/master..master` = 103 文件，+5373 / −1112。

## 本轮基线测试

| 测试 | 结果 |
|------|------|
| Bun 全量（16 文件） | 280 通过 / 0 失败 / 3290 断言 |
| Rust `herdr-app` | 679 通过 / 1 失败 / 2 忽略 |
| Rust `herdr-shell` | 705 通过 / 21 失败（Windows 路径/符号链接限制，与基线一致） |

`window::tests::mods_post_system_notifications` 单独重跑通过（2 passed），是全量并行时的
调度器竞争（`Detected activity on thread None … Your test is not deterministic`），
与本地化无关。

## 本轮发现的问题

### A. 破坏性 Bug（必须修）

1. **`settings.system` 一键两义**（`defaults/frame/settings/pages/alerts.js:29`）
   提醒页的「应用内 / 系统」分段用了 `settings.system`，中文值是「跟随系统」，
   于是中文界面里通知位置显示成「跟随系统」，与「外观」的配色模式同名同值但语义不同。
   → 新增独立键 `settings.notification_system`（中文「系统」）。

2. **欢迎页外观选择器显示的是键名而不是文案**（`defaults/frame/welcome/main.js:18-22`）
   `APPEARANCES` 改成 `[null, "settings.system", "system"]` 后，`segment()` 直接把第二项
   当作 label 渲染，于是中文界面显示 `settings.system` / `settings.light` / `settings.dark`。
   `look.js` 用了 `APPEARANCES.map(([value, key, id]) => [value, tr(key, key), id])` 补翻译，
   欢迎页没补。→ 同样映射成 `tr(key, key)`。

3. **`palette/main.js` 的 `label()` 没有占位符替换**（`defaults/frame/palette/main.js:14`）
   `palette.no_match` / `palette.layout` / `palette.theme` 都带 `{query}` / `{name}`，
   但 `label()` 直接返回 `translate(key, args)` 的结果，没填参数，
   中文界面会显示「没有匹配「{query}」的结果」。→ 补上 `{name}` 替换。

### B. 漏翻译（本轮补齐）

4. `defaults/mods/sheet-side/main.js`
   - `:103` 侧栏底部的「This computer」标签 → `settings.this_computer`
   - `:107` 设置按钮 tooltip「Settings」 → `chrome.settings`
   - `:150` 「New space」按钮 tooltip → `menu.new_space`
   - `:93` 「N needs you」拼串 → `status.needs_you` / `status.needs_you_plural`
5. `defaults/mods/spaces/main.js:213` 「Couldn't connect.」→ `spaces.connect_failed`
6. `defaults/mods/win98/dialog.js`
   - `:782`「Control Panel」、`:789`「Entire Network」→ `win98.control_panel` / `win98.entire_network`
7. `defaults/mods/win98/desktop.js:93`「&Open」、`:97`「&Delete」→ `win98.open` / `win98.delete`
8. `defaults/mods/win98/taskbar.js` 里 `&Programs` / `Mines` / `Solitaire` / `&Spaces` /
   `&Control Panel` / `&Display...` / `&Layouts` / `&Taskbar & Start Menu...` / `&Find` /
   `&Commands...` / `&Agents...` / `&Help` / `(Empty)` → 补键。
9. `defaults/frame/settings/pages/herd.js:233` 机器状态 `${state}` 未翻译。

### C. 翻译质量问题

10. `settings.appearance` 的中文「外观模式」与 `settings.look` 的「外观」重复且含义重叠
    → `settings.appearance` 改「外观」，`welcome.appearance` 保持「外观模式」。

### D. 已确认无需处理

- `english.only` 故意只有英文。
- 7 条中英同值的键是产品名/技术名（Herdr、Agent、Mod、Esc、Alt、WSL、Windows）。
- `common.needs_login` 与 `common.needs_login_run` 是同一句话的两种上下文用法（重复键，保留）。
- 终端输出、用户自己的空间/标签名、字体名、快捷键不属于翻译范围。
