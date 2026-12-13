# 任务计划：上游差异复核 + 简体中文翻译修复（第三轮独立复核）

## 目标

第三轮独立复核本地分支与上游 `master` 的差异，检查本地改动是否造成行为破坏，
检查简体中文翻译的质量与缺失，全部修复。

## 当前状态

完成。上游 `master` 无新提交（本地领先 35）。基线：Bun 290 通过、Rust 687 通过。

## 各阶段

### 阶段 1：上游差异复核
- [x] `git fetch upstream`，上游 `3b155aa` 无新提交，本地领先 35
- [x] 审阅 `git diff upstream/master..master`（106 文件，+5321 / −1131）
- [x] 审阅 `defaults/`、`src/`、`api/`、`scripts/`、`justfile`、`ci.yml` 全部本地改动
- **状态：** complete

### 阶段 2：基线测试
- [x] Bun 全量：290 通过 / 0 失败
- [x] Rust `herdr-app --bins`：686 通过 / 0 失败 / 2 忽略
- **状态：** complete

### 阶段 3：独立审查发现
- [x] **Bug A1（破坏性）**：`src/main.rs` 在计算 `fresh` 之前调用 `settings::load_person()`，
      而 `load_person()` 会在 settings.json 缺失时创建它。于是 `fresh` 永远是 `false`，
      首次启动的系统文字缩放（`first_zoom`）永远不生效。
- [x] **Bug A2（竞态）**：`i18n::CURRENT` 是进程级全局，多个测试各自 `set_locale`，
      互相干扰 → `cargo test --bins i18n::` 随机失败（15 轮内必现）。
- [x] **Bug A3（竞态）**：`settings::set()` 在每次安装设置时重发语言，会把别的测试
      选的语言改回英文。
- [x] **漏翻 3 处**：`window.rs` 的两条「布局选项决定显示/尺寸」与一条
      「只能改受支持的字段」，仍是英文。
- [x] **文档门禁失败**：`README.md` 里的 `cargo test -p herdr-app <filter>` 被文档
      检查器误认成调用应用二进制 → `just docs-check` 失败（CI 会红）。
- [x] 独立扫描 Rust/JS 上屏点：Rust 侧除上述 3 处外无漏翻；JS 侧 win98 标签全有键
- [x] 键集一致性：en 1057 / zh 1056（差 `english.only`，故意）；占位符全一致
- [x] 同英文不同译文逐条核对：3 组（Done/System/None）语义均正确
- [x] API 兼容性基线（`api/` vs `api/released/`）：通过
- **状态：** complete

### 阶段 4：修复
- [x] **A1**：`settings::peek_locale()` 只读不写；`main.rs` 用它发布语言，
      `fresh` 恢复为真正的「首次启动」
- [x] **A2**：`i18n::LanguageGuard` 让改语言的测试串行；macOS 菜单、WSL 等待、
      启动失败、符号链接等断言英文的测试都持守卫
- [x] **A3**：`settings::set()` 在测试里不再重发语言
- [x] **漏翻 3 处**：`window.option_binds_visibility` / `window.option_binds_size` /
      `window.layout_edit_not_allowed`（中英各一条）
- [x] **文档门禁**：`cargo test --package=herdr-app <filter>` 不再被误判
- **状态：** complete

### 阶段 5：验证与交付
- [x] Bun 全量：290 通过 / 0 失败
- [x] Rust 全量：687 通过 / 0 失败 / 2 忽略（基线 686，+1）
- [x] `i18n::` 子集连跑 40 轮无失败（修复前 15 轮内必现）
- [x] `cargo test --locked --test api_lock`：2 通过
- [x] `bun scripts/docs.ts check`：通过
- [x] 端到端：隔离 `HERDR_APP_HOME` 下 `--help` / `ls` 不再创建 settings.json
- **状态：** complete

## 关键决策

### A1 修法：读语言不写文件

`settings::load_person()` 会在文件缺失时写入默认值。启动时为了发布语言而调用它，
就把「首次启动」变成了「已安装」——`first_zoom`（按屏幕宽度与系统文字大小定的
初始缩放）从此再也不生效。

新增 `settings::peek_locale()`：只读 settings.json 里的 `locale`，读不到就当没有。
`main.rs` 用它发布语言，`fresh` 的计算回到干净的状态。

### A2/A3 修法：语言是进程级状态，测试里要串行

界面语言是整个应用的一个设置，后台线程也要用，所以它不能放在 `thread_local!` 里。
但进程级状态意味着并行测试会互相干扰：

- `i18n::tests::*` 改语言 → 别的测试读到的语言跟着变
- `mod_files` 的后台线程测试改语言 → 同上
- `settings::set()` 每次安装设置都重发语言 → 把别的测试选的语言改回英文

修法：`i18n::LanguageGuard` 持一把进程内的锁（`Mutex`），改语言的测试拿住它，
其它读语言的测试也就被挡住了；`settings::set()` 在 `cfg(test)` 下不再重发语言，
测试自己选的语言不会被冲掉。

### 漏翻 3 处为什么漏过了

Rust 侧漏翻扫描的门槛是「首字母大写 + 至少两个词 + 不含 `/ \ _ { }`」。
`{id:?} visibility is set by a layout option in Settings → Look` 以 `{` 开头，
被当成占位符跳过了。放宽这一处的扫描：占位符开头的整句也扫。
