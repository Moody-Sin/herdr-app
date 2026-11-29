# 简体中文 i18n 集成实施计划

> **给代理执行者：** 必须使用 `superpowers:subagent-driven-development` 或 `superpowers:executing-plans` 逐任务执行本计划。所有步骤使用复选框跟踪。

**目标：** 为 Herdr 独立维护的中文集成仓库增加可切换的英文与简体中文运行时界面，并更新根 README 的仓库定位说明。

**架构：** 新增一份随应用构建的双语翻译资源。Rust 通过内部翻译模块读取资源，默认 JavaScript mods 通过 `herdr` 模块使用同一组键和当前语言。设置新增可选语言字段，未设置或无效时使用英文，界面固定文案缺失时回退英文。

**技术栈：** Rust、Serde、GPUI、QuickJS mod API、默认 JavaScript mods、Bun 测试、现有 API 锁定脚本。

**设计文档：** `docs/superpowers/specs/2026-11-24-simplified-chinese-i18n-design.md`

## 全局约束

- 支持 `en-US` 与 `zh-CN`，默认保持英文。
- 保持命令 ID、参数、设置 JSON 键、文件格式、mod API 和用户自定义内容兼容。
- 翻译资源随应用构建，运行时不依赖网络。
- 新增 mod API 后运行 `just api-update` 并通过 API 兼容性检查。
- 不修改上游远程配置，不向上游推送 PR，不把本仓库描述为上游官方发行版。
- 所有新增代码、文档和用户可见文案使用简体中文，代码标识符、命令 ID、路径和协议字段保留原文。
- 不覆盖用户已经编辑的设置、布局、mod 和键位文件。

## Review Focus

- 缺少中文键时必须显示英文原文，不能显示空白或抛出渲染异常。由任务 1 的资源测试和任务 3 的 mod 测试覆盖。
- `settings.json` 缺少语言字段、包含未知字段或语言值无效时必须保持可读并使用英文。由任务 2 的设置测试覆盖。
- 语言切换后当前窗口和已打开 overlay 必须使用新语言。由任务 2 的 Rust 语言状态测试和任务 3 的脚本测试覆盖。
- 动态参数中含引号、换行、数字或缺失参数时必须保持可读。由任务 1 的格式化测试覆盖。
- 用户自定义 mod、命令 ID、更新日志解析和既有英文快照不能因新增翻译入口改变行为。由任务 3、任务 4 和任务 5 的回归测试覆盖。

---

### Task 1：建立统一翻译资源和 Rust 翻译模块

**文件：**
- 新建：`defaults/locales/en-US.json`
- 新建：`defaults/locales/zh-CN.json`
- 新建：`src/i18n.rs`
- 修改：`src/main.rs`
- 测试：`src/i18n.rs` 内单元测试

**接口：**
- 提供 `pub const DEFAULT_LOCALE: &str = "en-US"`。
- 提供 `pub const SUPPORTED_LOCALES: &[&str] = &["en-US", "zh-CN"]`。
- 提供 `pub fn text(locale: &str, key: &str, args: &BTreeMap<String, String>) -> String`。
- 提供 `pub fn is_supported(locale: &str) -> bool`。
- 翻译键缺失时按当前语言、英文、键名顺序返回。

- [ ] **步骤 1：** 为英文直出、中文命中、中文缺失回退、无效语言回退和命名参数替换编写失败测试。
- [ ] **步骤 2：** 运行 `cargo test i18n`，确认测试因模块或资源不存在失败。
- [ ] **步骤 3：** 实现资源解析和查找模块。资源通过 `include_str!` 编译进应用，使用稳定键名和 JSON 对象，参数替换只处理明确的 `{name}` 形式。
- [ ] **步骤 4：** 把模块注册到 `src/main.rs`，不改变现有启动流程。
- [ ] **步骤 5：** 运行 `cargo test i18n`，确认全部通过。

### Task 2：增加语言设置和 Rust 界面语言状态

**文件：**
- 修改：`src/settings.rs`
- 修改：`src/window.rs`
- 修改：`defaults/frame/settings/main.js`
- 修改：`defaults/herdr.d.ts`
- 修改：`api/gpui-kit.d.ts` 或对应生成声明入口
- 测试：`src/settings.rs`、`scripts/settings.test.ts` 相关测试

**接口：**
- 在用户设置结构增加 `locale: Option<String>`，缺省解析为 `en-US`。
- 提供窗口侧当前语言读取和变更入口，语言改变后触发当前视图重新渲染。
- 在 `herdr` API 增加 `translate(key: string, args?: Record<string, string | number>): string`。
- `translate` 使用当前窗口语言并按任务 1 的回退规则返回字符串。

- [ ] **步骤 1：** 增加设置解析测试，覆盖缺少 `locale`、`locale: "zh-CN"`、未知值和未知设置字段。
- [ ] **步骤 2：** 运行 `cargo test settings` 和 `bun test scripts/settings.test.ts`，确认新增断言先失败。
- [ ] **步骤 3：** 在 `src/settings.rs` 保持旧 JSON 兼容，增加有效语言判断和写回逻辑。
- [ ] **步骤 4：** 在窗口状态中接入当前语言，让设置变更广播到 Rust 原生界面和 mod 运行时。
- [ ] **步骤 5：** 在 Settings → Look 增加语言选择，选择后写入 `settings.json`，保留已有字段和并发写入保护。
- [ ] **步骤 6：** 注册 `translate` mod API，并同步生成或更新锁定声明。
- [ ] **步骤 7：** 运行 `cargo test settings`、`bun test scripts/settings.test.ts` 和 API 锁定测试，确认通过。

### Task 3：替换默认 frame 与 mods 的用户可见文本

**文件：**
- 修改：`defaults/frame/palette/main.js`
- 修改：`defaults/frame/settings/main.js`
- 修改：`defaults/frame/welcome/main.js`
- 修改：`defaults/frame/feedback/main.js`
- 修改：`defaults/frame/whatsnew/main.js`
- 修改：`defaults/frame/*/mod.json`
- 修改：`defaults/mods/agents/main.js`
- 修改：`defaults/mods/files/main.js`
- 修改：`defaults/mods/changes/main.js`
- 修改：`defaults/mods/worktree/main.js`
- 修改：`defaults/mods/menu/main.js`
- 修改：`defaults/mods/new-menu/main.js`
- 修改：`defaults/mods/picker/main.js`
- 修改：`defaults/mods/spaces/main.js`
- 修改：`defaults/mods/tabs/main.js`
- 修改：`defaults/mods/terminals-bar/main.js`
- 修改：`defaults/mods/terminals-pane/main.js`
- 修改：`defaults/mods/toast/main.js`
- 测试：`scripts/palette.test.ts`、`scripts/settings.test.ts`、各已有 mod 测试

**接口：**
- 所有固定 UI 文本通过 `translate(key, args)` 读取。
- 命令项内部的 `command`、`args`、mod 名称、布局名、文件路径和用户代理标题保持原值。
- 更新说明中固定标题和月份名称使用翻译键，发布条目正文使用双语资源覆盖或英文回退。

- [ ] **步骤 1：** 建立翻译键清单，覆盖每个默认 frame 和 mod 的用户可见固定文案，保留动态内容的参数边界。
- [ ] **步骤 2：** 为 palette、settings、agents 和 feedback 增加翻译函数调用测试，确认测试先识别到未接入文本。
- [ ] **步骤 3：** 逐个替换默认 frame 和核心 mods 的固定文案，中文资源填写简体中文，英文资源保留当前原文。
- [ ] **步骤 4：** 处理复数、状态和动态参数，确保代理名称、路径、命令、版本和用户内容不被翻译。
- [ ] **步骤 5：** 运行 `bun test scripts/palette.test.ts scripts/settings.test.ts scripts/agents.test.ts scripts/files.test.ts scripts/changes.test.ts scripts/tabs.test.ts scripts/picker.test.ts`，修复所有回归。
- [ ] **步骤 6：** 对翻译键清单和源码中的固定用户可见文本做搜索核对，补齐遗漏后重复脚本测试。

### Task 4：替换 Rust 原生界面和错误提示中的用户可见文本

**文件：**
- 修改：`src/window.rs`
- 修改：`src/window/titlebar.rs`
- 修改：`src/window/floats.rs`
- 修改：`src/update.rs`
- 修改：`src/update_notes.rs`
- 修改：`src/commands.rs`
- 修改：其他由搜索清单确认包含用户可见固定文本的 `src/*.rs`
- 测试：相关 Rust 单元测试和窗口渲染测试

**接口：**
- Rust 用户可见文案统一调用任务 1 的翻译模块。
- 内部日志、协议错误、测试 fixture、终端真实输出和用户提供的文本保持原值。
- 命令 ID、键位名和 JSON 字段名保持原值，只有描述和标题翻译。

- [ ] **步骤 1：** 按 UI 渲染、toast、确认框、更新状态、命令描述和窗口控件分类建立 Rust 文案清单。
- [ ] **步骤 2：** 为至少一个中文窗口渲染路径和英文回退路径增加失败测试。
- [ ] **步骤 3：** 替换清单中的用户可见文本，避免在通用错误类型中改变内部错误字符串。
- [ ] **步骤 4：** 更新更新说明渲染固定文案，保持 CHANGELOG 解析、版本排序和 spotlight 行为不变。
- [ ] **步骤 5：** 运行 `cargo test` 的受影响测试和 `just check`，修复编译、快照和行为回归。

### Task 5：同步默认代理指南、根 README 和项目记录

**文件：**
- 修改：`README.md`
- 修改：`defaults/AGENTS.md`
- 修改：`src/SKILL.md`
- 修改：`CHANGELOG.md`，仅在项目已有发布约定要求时增加未发布条目
- 修改或新建：`lessons.md`，仅记录可复用的 i18n 踩坑

**内容：**
- 根 README 全文使用简体中文，保留真实安装、使用、隐私、代理和源码构建命令。
- README 开头明确说明本仓库独立维护简体中文 i18n 集成，基于上游代码进行本地化改动，与上游仓库独立，不代表上游，不向上游推送 PR。
- `defaults/AGENTS.md` 说明语言设置、`locale` 设置键和 `translate` API，保持它作为用户代理指南的定位。
- `src/SKILL.md` 增加语言切换和翻译 API 的代理可见行为说明。

- [ ] **步骤 1：** 先运行文档检查，记录生成指南和技能文件的同步要求。
- [ ] **步骤 2：** 重构根 README，去除会误导为上游官方文档的表述，链接和命令逐项核验。
- [ ] **步骤 3：** 更新默认代理指南和窗口技能，写明 `locale` 与 `translate` 的实际用法。
- [ ] **步骤 4：** 根据实际新增行为决定是否更新 CHANGELOG，避免把未发布内部工作伪装成已发布功能。
- [ ] **步骤 5：** 写入一条简短、可复用的 lessons 记录，避免重复踩翻译回退或生成声明不同步的问题。
- [ ] **步骤 6：** 运行 `just docs-check` 或仓库可用的等价检查。

### Task 6：端到端验证和清单闭合

**文件：**
- 不预设代码修改，只有验证失败时修改对应任务文件。
- 测试：现有 Rust、Bun、API、文档和隔离应用验证入口。

- [ ] **步骤 1：** 运行 `just api-update`，检查声明差异只包含翻译 API 的预期变更。
- [ ] **步骤 2：** 运行 `just check`，修复所有编译和测试失败。
- [ ] **步骤 3：** 使用隔离 `HERDR_APP_HOME` 启动测试构建，验证英文与简体中文切换、设置重启持久化、命令面板、欢迎页、反馈、更新说明、代理侧栏、文件、变更和工作树。
- [ ] **步骤 4：** 使用源码搜索核对 Rust 和默认 mods 的用户可见固定文本，逐项确认有翻译键或明确属于用户内容、协议字段、日志或第三方资源。
- [ ] **步骤 5：** 运行 `git diff --check`、`git status --short` 和完整测试命令，删除临时截图、隔离目录和其他垃圾文件。
- [ ] **步骤 6：** 进行最终兼容性检查，确认没有修改远程、没有新增 PR 操作、没有改变用户数据格式语义。
