# 任务计划：上游差异复核与中文翻译质量修复

## 目标

检查本地分支与上游最新 `master` 的差异，检查本地修改是否造成破坏，
检查并修复简体中文翻译的质量与缺失。

## 当前状态

本轮完成。上游无新提交（本地已含最新基线 `3b155aa`）。修复 3 个破坏性 Bug、
补齐 12 处漏翻译、修正 9 条译文，新增 3 个中文渲染守门测试。
全量测试通过（Bun 280 / Rust 683）。

## 各阶段

### 阶段 1：上游差异复核
- [x] `git fetch upstream`，确认上游 `3b155aa` 无新提交，本地领先 33 个提交
- [x] `git diff --stat upstream/master..master`：103 文件，+5373 / −1112
- [x] 逐目录审阅差异：`src/`、`crates/`、`defaults/`、`scripts/`、`api/`、`tests/`
- [x] 确认上游行为未被本地化破坏
- **状态：** complete

### 阶段 2：基线测试
- [x] Bun 全量：280 通过 / 0 失败
- [x] Rust `herdr-app`：679 通过 / 1 失败 / 2 忽略
- [x] 定位 `mods_post_system_notifications` 为并行调度竞争（单独重跑通过）
- [x] `kitchen_sink` 为上游 Windows QuickJS zlib 限制（`git stash` 对照确认）
- **状态：** complete

### 阶段 3：翻译质量与缺失审查
- [x] 键集一致性、占位符一致性、死键检查（既有门禁）
- [x] 扫描所有内置 JS 的「上屏点」找漏翻英文
- [x] 扫描 Rust 侧的「上屏点」（既有门禁）
- [x] 逐条比对同英文不同译文的键
- [x] 复核 Win98 访问键在中文里的保留
- **状态：** complete

### 阶段 4：修复
- [x] Bug 1：`settings.system` 一键两义 → 新增 `settings.notification_system`
- [x] Bug 2：欢迎页外观选择器显示键名 → `APPEARANCES` 加英文回落并翻译
- [x] 补 12 处漏翻译（侧栏、空间列表、设置设备页、Herdr 98 托盘）
- [x] 修正 9 条译文（「已发布」→「可用」、「外观模式」→「配色」等）
- [x] 统一 `tr("key", "English")` 形式（欢迎页 45 处）
- **状态：** complete

### 阶段 5：守门加强
- [x] `the_welcome_page_renders_in_simplified_chinese`（红绿验证）
- [x] `the_palette_renders_in_simplified_chinese`
- [x] `the_sidebar_renders_in_simplified_chinese`
- [x] 提醒页断言补「不能出现『跟随系统』」
- **状态：** complete

### 阶段 6：验证与交付
- [x] Bun 全量 280 通过 / 0 失败
- [x] Rust `herdr-app` 683 通过 / 0 失败 / 2 忽略
- [x] Rust `herdr-shell` 707 通过 / 19 失败（与基线 20 失败同一批，Windows 环境限制）
- [x] `git diff --check` 无空白错误
- [x] 更新 CHANGELOG、lessons.md、findings.md
- **状态：** complete

## 关键问题

1. 上游最新改动是否与中文分支存在会改变行为的冲突 → 无新提交，无冲突。
2. 本地化是否误改了命令、配置键、文件格式或 mod API → 没有。
3. 新增界面文案、占位符和翻译回退是否完整且质量可接受 → 修了 3 个 Bug、9 条译文。

## 已做决策

| 决策 | 理由 |
|------|------|
| 同一段英文在不同语境下分成不同的翻译键 | 一个键只能有一个意思，否则中文界面会自相矛盾 |
| 欢迎页把英文回落写进选项数组 | 键名不是文案；回落让旧版 Herdr 也能显示英文 |
| 「可用」而不是「已发布」 | 更新页那行旁边是「下载」按钮，说「已发布」不对 |
| 不动 `defaults/mods/win98/` 的菜单标签 | `kit.js` 的 `label()` 按英文原文查键，已自动翻译 |
| 不提交、不推送 | 用户要求检查和修复，未授权外部发布 |
