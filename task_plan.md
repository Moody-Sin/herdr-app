# 任务计划：上游差异与中文本地化完整审查

## 目标

将当前中文集成分支同步到最新上游基线，修复由本地化与上游合并造成的功能破坏，补齐并校正简体中文翻译，并用完整测试验证。

## 下一步

本轮完成：合并上游 24 个提交、重新本地化上游重写的设置页与 herd 功能、
修复合并引入的括号不平衡与测试正则问题、补 107 条中文文案、修掉合并前
就存在的 `files.test.ts` 缺陷、新增两个中文渲染守门测试。
全部测试通过（Bun 290 / Rust 680）。下一步是提交本轮改动并汇报。

## 当前阶段

阶段 12

## 各阶段

### 阶段 1：需求与发现
- [x] 理解用户意图
- [x] 确定约束条件和需求
- [x] 将发现记录到 findings.md
- **状态：** complete

### 阶段 2：规划与结构
- [x] 确定技术方案
- [x] 确认上游合并与本地化检查边界
- [x] 记录决策及理由
- **状态：** complete

### 阶段 3：实现
- [x] 合并上游最新改动并解决冲突
- [x] 修复行为回归
- [x] 补齐和校正翻译
- [x] 更新必要的测试、文档与 lessons.md
- **状态：** complete

### 阶段 4：测试与验证
- [x] 运行本地化专项测试
- [x] 运行完整 Bun 与 Rust 测试
- [x] 检查最终 diff、上游差异和工作区垃圾文件
- [x] 记录 Windows QuickJS kitchen-sink 的 deflate/inflate 阻塞
- **状态：** complete

### 阶段 5：交付
- [x] 检查所有输出文件
- [x] 确保交付物完整
- [x] 汇报未能在当前平台验证的项目
- **状态：** complete

### 阶段 6：译文质量审查与优化
- [x] 刷新上游基线并合并新增的 `793d99a`、`a5b0c75`
- [x] 逐条审查 zh-CN 译文质量
- [x] 修复上游新增终端提示的翻译遗漏
- [x] 复验翻译专项、Rust 全量和 Bun 全量门禁
- **状态：** complete

### 阶段 7：最终交付核对
- [x] 核对最新上游已合并且工作区差异仅包含本地化修复与测试超时适配
- [x] 核对无垃圾文件、无资源缺失；`git diff --check` 通过
- [x] 记录上游 QuickJS Buffer/zlib 测试阻塞及 Windows 验证边界
- **状态：** complete

### 阶段 9：崩溃修复与原生界面译文补齐
- [x] 定位语言切换导致设置页崩溃的根因（render 阶段新建 `InputState`）
- [x] 修复崩溃：把输入框的创建移到事件处理器
- [x] 补齐 Rust 原生界面 45 条遗漏译文并接入翻译键
- [x] 新增 Rust 侧守门测试 `the_rust_side_shows_no_english_of_its_own`
- [x] 更新 README 与 lessons.md
- **状态：** complete

### 阶段 8：本轮新鲜复核
- [x] 刷新上游引用并重新确认共同基线
- [x] 运行翻译专项与全量构建测试
- [x] 分析译文原样项、键覆盖、占位符和调用覆盖
- [x] 确认本轮没有由本地化引起的可修复产品缺陷，并记录上游运行时阻塞
- **状态：** complete

### 阶段 10：合并上游 0.1.21 基线（更新模式）
- [x] 刷新 `upstream/master`（`d36da24`），合并上游 5 个新提交
- [x] 解决 7 个冲突文件：README、settings/main.js、sheet-side、sheet-tabs、workspace-chrome、settings.rs、window.rs
- [x] 保留上游行为（更新模式、`segmented()` 通用组件、隐藏标签计数），叠加本地 `tr()` 本地化
- [x] 为上游新增界面文案补 31 条翻译键（设置 › 更新、标签页计数、更新提示条）
- [x] 翻译 Rust 侧三条会进 toast 的英文错误（更新被禁用、herdr-core 已是最新）
- [x] 新增端到端渲染测试 `the_updates_settings_render_in_simplified_chinese`
- [x] 新增 settings.json 写入测试（更新模式落到 `updates` 键）
- [x] 清理 8 条因上游改版而失效的翻译键
- [x] 更新 CHANGELOG、lessons.md、src/SKILL.md
- **状态：** complete

### 阶段 11：本轮审查与守卫加强
- [x] 确认工作区是未提交的合并结果（`3adf94b` + `upstream/master` 5 个新提交 + 人工冲突解决）
- [x] 全量测试：Bun 261 通过、Rust 664 通过（kitchen-sink 仍为上游 Windows QuickJS zlib 阻塞）
- [x] 核对合并冲突：上游行为（更新模式、隐藏标签计数、CADisplayLink、serde_json）均保留，本地只叠 `tr()` 包装
- [x] 核对翻译：键集一致（英文 934 / 中文 933，差 `english.only`）、占位符一致、无死键、无漏翻英文
- [x] 用临时端到端扫描（中文 host 渲染全部内置 mod/frame）找出残留英文
- [x] 新增守卫测试 `the_look_settings_render_in_simplified_chinese`（红绿验证）
- [x] 更新 lessons.md
- **状态：** complete

### 阶段 12：合并上游 24 个提交并重新本地化
- [x] 刷新 `upstream/master`（`3b155aa`），合并上游 24 个提交
- [x] 解决 10 个冲突文件（取上游结构 + 重新本地化）
- [x] 重新本地化上游重写的设置页（`main.js`/`ui.js`/`store.js`/`pages/*.js`）
- [x] 重新本地化 herd 功能、添加设备、欢迎页、侧栏
- [x] 补 107 条中文文案（英文资源 934 → 1041 键）
- [x] 恢复上游删掉的布局选项翻译（`layout.option.*`）
- [x] 恢复 `segmented()` 的稳定元素 id 与菜单项的 `id: "color"` 标记
- [x] 修复合并引入的括号不平衡（5 个文件）
- [x] 修复上游测试文件的 `\n` → `\r?\n` 正则与 `herdr` mock 缺 `translate`
- [x] 修掉合并前就存在的 `scripts/files.test.ts` 缺陷（`tr` 助手）与 Windows 超时
- [x] 补齐 Rust 侧英文扫描的 `title:` / `body:` sink 并本地化 `src/alert.rs`
- [x] 新增两个中文渲染守门测试（提醒、隐私），抽出共用助手
- [x] 全量验证：Bun 290 通过、Rust 680 通过、翻译专项 11 通过、api-lock 46 通过
- [x] 更新 CHANGELOG、README、lessons.md
- **状态：** complete

## 关键问题

1. 上游最新改动是否与中文分支存在会改变行为的冲突。
2. 新增界面文案、Win98 标签、占位符和翻译回退是否完整且质量可接受。
3. 本地化是否误改了命令、配置键、文件格式或 mod API。

## 已做决策

| 决策 | 理由 |
|------|------|
| 以刷新后的 `upstream/master` 为基线 | 用户要求检查与上游差异，旧的本地上游引用已过时 |
| 采用上游合并后逐冲突修复 | 能覆盖所有上游提交，避免漏选行为修复 |
| 保留现有英文键作为稳定 ID，并仅修正中文值或缺失接入 | 兼容已发布版本与用户数据 |
| 设置页整体重写时取上游结构、重新本地化 | 上游把设置页拆成 9 个文件并改了数据结构，逐块保留本地 `tr()` 会破坏上游行为 |
| `segmented()` 的元素 id 用第三项的稳定短名 | 用译文做 id 会让切语言时元素 id 变化，测试与外部自动化会跟丢 |
| 菜单项用 `id: "color"` 而不是文案判断 | 上游用 `item.label === "Color"` 判断颜色项，翻译后会失效 |
| 不提交、不推送 | 用户要求检查和修复，未授权外部发布 |
| Windows 上 bun 测试超时按既有做法只调该文件 | 上游原版在同环境同样超时，属环境固有问题 |

## 遇到的错误

| 错误 | 尝试次数 | 解决方案 |
|------|---------|--------|
| 使用 Windows `if exist` 语法执行在 Bash 中失败 | 1 | 改用 POSIX `test`，并删除误生成的空文件 `nul` |
| `git merge` 因未配置提交者身份失败 | 1 | 仓库级设置 `user.name`/`user.email` 为既有提交者 |
| 基线 worktree 缺少 git 子模块，ghostty-sys 无法编译 | 1 | 改为在主仓库内直接复现与对照上游文件内容 |
| `git checkout -- <file>` 误删了 5 个文件的本地化改动 | 1 | 用同一套替换脚本重新施加（并借此修正了括号数） |
| 批量替换后 5 个 JS 文件括号不平衡 | 1 | 用 TypeScript 解析器定位行号，逐个补右括号；改用 `tr("key", "text")` 时末尾要多一个 `)` |
| Python 改写文件把行尾从 LF 变成 CRLF，导致上游测试的 `;\n` 正则失效 | 1 | 把测试正则改回 `\r?\n`（lessons.md 已有此条） |
| `node --check` 报的括号位置离出错处很远 | 1 | 改用 `node_modules/typescript` 的 `parseDiagnostics`，行列准确 |
| `scripts/files.test.ts` 报 `tr is not defined` | 1 | 切片要连 `tr` 助手一起取，并给 `new Function` 传 `translate` |
| `scripts/settings.test.ts` 报 `Export named 'translate' not found` | 1 | `mock.module("herdr", ...)` 补上 `translate` |
