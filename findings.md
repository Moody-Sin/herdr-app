# 发现与决策

## 需求

- 检查当前分支与上游最新 `master` 的全部差异。
- 检查本地修改是否造成行为破坏。
- 检查简体中文翻译质量与缺失。
- 在工作区内完成必要修复和优化，并进行测试验证。

## 研究发现

- 当前分支为 `master`，远程 `origin` 指向 `Moody-Sin/herdr-app`，`upstream` 指向 `herdrdev/herdr-app`。
- 已刷新 `upstream/master` 到 `c915328`。当前 HEAD 为 `8f893a3`，本地提交包含中文集成，且上游在共同基线后新增了 25 个提交。
- 工作区最初只有空文件 `nul`，已删除。规划文件是本次任务新增的未跟踪文件。
- 中文集成涉及 `src/i18n.rs`、设置/窗口/原生提示、内置 frame 和 mods、Win98、英文及简体中文资源，以及翻译覆盖测试。
- `justfile` 提供 Bun 专项测试、Rust 测试和 vendored `gpui-base` 测试。Windows 版本的 `just test`不含 `test-base`。
- `README.md` 已说明上游关系、语言设置、资源路径和翻译测试入口。

## 技术决策

| 决策 | 理由 |
|------|------|
| 以刷新后的 `upstream/master` 为比较和合并基线 | 旧远程引用落后，无法覆盖用户要求的最新差异 |
| 先合并上游再检查翻译 | 上游新增文案和行为会改变遗漏与回归的检查范围 |
| 使用现有覆盖测试作为第一层翻译门禁，再人工审查中文语义 | 现有测试能证明键、占位符和硬编码英文覆盖，人工审查负责质量 |
| 不改公开命令、设置键、布局格式和 mod API | 项目兼容性要求和本地化目标都要求保持稳定 |

## 当前审查发现

- 初始上游基线为 `5878172`；审查期间上游新增 `793d99a` 和 `a5b0c75`，已刷新并合并到当前分支。当前 `upstream/master` 已是 `HEAD` 的祖先。
- 相对上游的 84 个文件差异主要是完整简体中文集成，当前未提交改动仅是 6 个文件，需单独验证这些改动是否与既有翻译门禁一致。
- 现有翻译测试覆盖键集合、占位符、调用键、动态 Win98 标签和 JavaScript 英文硬编码，但它们不能判断中文措辞是否自然，也不能覆盖 Rust 中所有 `tr` 调用的回退文案一致性。
- `src/i18n.rs` 通过 `selected.or(english)` 实现缺失翻译回退。当前资源测试把 `english.only` 作为有意例外，需要确认这不会掩盖其他中文值原样复制英文的问题。

## 验证阶段发现

- Bun 全量 Windows 门禁为 256 项通过、1 项失败。失败测试 `git grouping reads refs for normal, detached, unborn and bare worktrees` 在执行 `git checkout --detach` 后仍读到旧的 `topic` 状态，并随后超过 5 秒测试超时。该行为复现于单测隔离运行，当前分支相对上游只修改了该测试的换行兼容和路径分隔符断言，没有修改被测的 `spaces` 逻辑。
- Rust 全量测试为 647 项通过、2 项忽略。唯一失败是上游新增的 kitchen-sink 在 Windows QuickJS 中执行 `inflateSync(deflateSync("hello"))` 报 `incomplete deflate stream`。同一失败在只运行该测试时稳定复现，失败发生在本地化调用之前，且当前分支只给 fixture 增加了 `translate` API 覆盖调用，不涉及 zlib 实现。
- 当前没有证据表明上述两个失败由简体中文集成造成。没有修改上游 QuickJS、压缩模块或 worktree 业务逻辑来掩盖环境失败。
- 新上游终端控制提示原本直接写死 `Another client is controlling this pane` 和 `Click to fit`，已接入 `window::tr`，新增中英文资源键 `terminal.another_client` 与 `terminal.click_to_fit`。
- 最新资源共 825 个英文键、824 个中文键，唯一缺少项是有意保留英文的 `english.only`；占位符和调用键专项测试通过。

## 遇到的问题

| 问题 | 解决方案 |
|------|---------|
| 在 Bash 中误用了 Windows `if exist` 语法并生成空文件 `nul` | 改用 POSIX `test`，删除 `nul`，后续遵循当前 shell 语法 |
| 设置页本机行使用静态连接说明，丢失活动 WSL 和待重启提示 | 改为渲染已计算的 `localAbout`，保留活动发行版、版本和重启提示 |
| Windows 隐藏 bare 仓库路径断言仍期待反斜杠 | 在 `scripts/spaces.test.ts` 中统一通过 `gitPath` 规范化路径 |
| kitchen-sink 在 Windows QuickJS 的 `inflateSync(deflateSync(...))` 稳定失败 | 单独重跑确认与本次改动无关，保留为当前环境的上游兼容性阻塞 |

## 本轮新鲜复核

- `git fetch upstream master --prune` 后，`upstream/master` 仍为 `a5b0c75`，且是当前 `HEAD` `60a2f4a` 的祖先。复核开始时工作区没有未提交产品改动，修复译文后仅新增 `defaults/locales/zh-CN.json` 及本次审计记录的工作区改动；`git diff --check` 通过。
- Bun Windows 专项共 257 项通过、0 项失败、2917 次断言。
- Rust `cargo test --locked -p herdr-app -p herdr-shell` 共 649 项通过、0 项失败、2 项忽略，另有上游 kitchen-sink 集成测试失败，错误为 `incomplete deflate stream`。
- 独立 `herdr-shell` 标准模块测试中，纯模块绘制测试在 Windows 上得到空快照，其余 4 项通过。该测试和 kitchen-sink 都位于上游运行时路径，当前分支没有修改 `crates/herdr-shell`、QuickJS 或 zlib 实现。
- kitchen-sink 的失败调用 `inflateSync(deflateSync("hello"))` 位于 fixture 中新增 `translate("app.settings", ...)` 调用之前。相对上游的 fixture 差异只有翻译 API 覆盖调用，故失败与本地化接入没有因果路径。
- 资源审计为英文 825 键、中文 824 键，唯一缺失键是显式豁免的 `english.only`。占位符完全一致。相同值只有 `Esc`、`Agent`、`Mod`、`Herdr`、`WSL`、`Windows` 等快捷键、产品名、技术名或平台名。
- Win98 菜单中的静态英文由 `kit.js` 的 `label()` 通过 `win98.*` 键统一翻译，`raw` 仅用于用户名称、空间名称等动态内容。Win98 专项测试和漏翻扫描均通过。

## 本轮新发现

- **切换语言会让设置页崩溃（严重）**：`defaults/frame/settings/main.js` 在 `render()` 里比对 `settings().locale`，语言变化时调用 `fontSearch()` 重建 `InputState`。渲染阶段禁止新建保留状态，运行时抛 `InputState.new(...) cannot run during render`，整页设置界面报错退出。修复是把输入框的创建移到字体列表打开的事件处理器。回归测试 `mods::render_tests::a_language_change_does_not_break_the_settings_frame`。
- **Rust 原生界面仍有 45 条硬编码英文**：终端发送提示、反馈校验与提交错误、WSL 的各类报错、文件读写限制、布局同步错误等直接进入界面。已全部改为翻译键，中英文资源同步补齐（英文键 825 → 885）。
- **原生界面缺少守门**：此前只有 JS 侧的 `locale-coverage.test.ts` 扫描漏翻，Rust 侧没有。新增 `i18n::tests::the_rust_side_shows_no_english_of_its_own`，按「进入界面的位置」扫描英文字面量，并经红绿验证。
- `api/gpui-kit.d.ts` 与 `api/released/gpui-kit.d.ts` 不一致是上游既有状态（上游自身也不一致），本次未触及；`api/herdr.d.ts` 只新增了 `translate`，无破坏性变更。

## 资源

- 上游远程：`https://github.com/herdrdev/herdr-app`
- 本地远程：`https://github.com/Moody-Sin/herdr-app`
