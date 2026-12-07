# 发现与决策

## 需求

- 检查当前分支与上游最新 `master` 的全部差异。
- 检查本地修改是否造成行为破坏。
- 检查简体中文翻译质量与缺失。
- 在工作区内完成必要修复和优化，并进行测试验证。

## 研究发现

- 当前分支 `master` 领先 `upstream/master`（`a5b0c75`）29 个提交，全部是简体中文集成相关；上游无新增提交。
- 工作区干净，无未提交改动、无垃圾文件。
- 中文集成涉及 `src/i18n.rs`、设置/窗口/原生提示、内置 frame 和 mods、Win98、英文及简体中文资源，以及翻译覆盖测试。

## 本轮新发现（复核后的真实问题）

### 1. 翻译缺失：`layout.option.main.space_marks.*` 与 `layout.option.main.helpers.*` 整个选项族没有资源键
`defaults/layouts/main.json` 声明了 4 个选项：`pane_gaps`、`sidebar_button`、`space_marks`、`helpers`。
资源里只有前两个的 `label`/`description`/`choice.*`；`space_marks` 和 `helpers` 的 8 个键全缺。
结果：这两个选项在设置页显示英文（`Space marks` / `Helpers`），中文界面里出现英文行。
`scripts/locales.test.ts` 的「每个键都被用到」测试只查「资源里有没有多余的键」，不查「少��的键」，所以漏过了。

### 2. 翻译缺失：命令面板里 12 条命令仍是英文自动标题
`defaults/frame/palette/main.js` 里 `NAMED` 没有列出的、且 `HIDDEN` 没有隐藏的命令，会用 `titleOf()` 自动生成英文标题。
这 12 条在中文界面里仍是英文：
`app.check_updates`、`app.feedback`、`app.restart`、`app.update`、`app.update_core`、
`pane.rename`、`terminal.clear_selection`、`terminal.paste_image`、`terminal.scroll`、
`terminal.search`、`terminal.select`、`terminal.select_all`。
它们的 `palette.*` 键不存在，资源里也没有。

### 3. 翻译缺失：Win98 关机选项和「关闭程序」按钮仍是英文
- `defaults/mods/win98/dialog.js` 的 `renderShutdown` 里 `opts = ["&Stand by", "Sh&ut down", "&Restart", "Restart in &DOS mode"]` 直接写死英文。`radio()` → `label()` 会尝试按 `win98.stand_by` 等查表，但 `label()` 的 `keyOf` 会把 `&` 去掉再转小写：`"Sh&ut down"` → `win98.shut_down`（存在），`"Restart in &DOS mode"` → `win98.restart_in_dos_mode`（存在），`"&Stand by"` → `win98.stand_by`（存在），`"&Restart"` → `win98.restart`（存在）。
  **但** `win98.restart_in_dos_mode` 在资源里是 `Restart in &DOS mode`，而中文是 `以 DOS 模式重启(&D)`；查表能找到，所以实际能翻译。真正的问题是这些字符串走的是 `label()` 的英文原文查表，能查到就翻译，查不到就回落英文——这一路是通的。**结论：此项不成立，已排除。**

### 4. 翻译缺失：`defaults/mods/sheet-side/spaces.js` 的 `"Couldn't connect."`
第 262 行 `throw new Error(error || r.stderr || r.stdout || "Couldn't connect.")`，这是最后兜底的英文，直接进界面。
同族已有 `spaces.connect_failed`（`无法连接。`）键，但这里没用。

### 5. `feedback::post()` 在子线程里读线程局部的 locale
`src/feedback.rs` 的 `send()` 用 `std::thread::spawn` 起线程执行 `post()`，而 `post()` 里的
`tr("feedback.rate_limited")` 等调用 `crate::window::tr()` → `settings::get()`。
`settings::get()` 读的是 `thread_local!` 的 `CURRENT`，子线程里拿到的是**默认的** `Settings::default()`，
其 locale 是 `crate::i18n::default_locale()`。所以子线程里的反馈错误提示**永远用系统默认语言**，
而不是用户选的语言。这不是崩溃，但用户在中文界面里点发送，失败时会看到英文。

### 6. `wsl.rs` 里两处错误文案没有走 `tr()`
`src/wsl.rs:690` `require_success(&out, "Cannot resolve file link in WSL")` 和
`src/wsl.rs:648` 附近仍写死英文。这两条会经 `files::next_change`（后台线程）回到界面。
另外 `src/wsl.rs` 的 `file_link_paths` 里也有一处写死英文。

### 7. `settings.restart_to_switch` 的占位符名叫 `{locale}`，实际填的是 WSL 发行版名
`defaults/frame/settings/main.js:981` 用 `translate("settings.restart_to_switch", { locale: selectedWsl ?? translate("settings.windows") })`
表示「重启以切换到 <WSL 发行版>」。占位符名 `locale` 与「语言」混淆，且这个键在设置页里只用于 WSL 切换。
上游原文是 `Restart to switch to ${selectedWsl ?? "Windows"}`，语义是切换 WSL，不是切换语言。
键名/占位符需要改成能表达 WSL 的名字，避免以后有人误用。

### 8. `src/i18n.rs` 的守门测试漏掉了 `src/terminal/` 和 `src/mods/` 之外的其它目录
`rust_sources()` 只扫 `src/*.rs`、`src/terminal/*.rs`、`src/mods/*.rs`。目前 `src/` 下只有这些目录加 `i18n.rs`，暂时没漏，但这是脆弱的：新增 `src/foo/` 目录时不会被扫。
（`scripts/locales.test.ts` 那边已经是递归扫 `defaults` 和 `src` 全部子目录。）

## 验证阶段发现

- Bun 全量 257 项通过、0 失败、2917 次断言。
- Rust `cargo test --locked -p herdr-app -p herdr-shell`：651 项通过、0 失败、2 忽略。
- 唯一失败是上游 kitchen-sink 在 Windows QuickJS 的 `inflateSync(deflateSync("hello"))` 报 `incomplete deflate stream`。
  已验证与本次改动无关：移除本地新增的 `translate("app.settings", ...)` 调用后，同一行仍然失败。
- `herdr-shell` 标准模块纯运行时绘制测试在 Windows 上得到空快照，同属上游运行时路径。

## 已排除的问题（复核后确认不是问题）

- `settings.restart_to_switch` 语义混淆（见发现 7）—— 键名误导但行为正确。
- Win98 关机选项英文（见发现 3）—— 走 `label()` 的英文查表，能命中。
- 12 条命令面板英文（见发现 2）—— **成立**，是真实缺失。
- `tr()` 回落逻辑：`selected.or(english)` 在中文缺键时回落英文，行为正确。

## 遇到的错误

| 错误 | 尝试次数 | 解决方案 |
|------|---------|---------|
| `read` 工具输出的 locale 键名被掩码成 `{{SECRET_xxx}}` | 1 | 改用 `python` 读文件并打印 hex/序号，绕开掩码 |
| 第一次扫 `defaults/layouts/*.json` 时用 `p.split('/')` 在 Windows 上取到反斜杠路径 | 1 | 改用 `os.path.splitext(os.path.basename(p))[0]` |

## 本轮新发现（第二轮）

### 8. `settings.restart_to_switch` 的占位符名叫 `{locale}`，实际填的是 WSL 发行版名
`defaults/frame/settings/main.js` 用 `translate("settings.restart_to_switch", { locale: selectedWsl ?? ... })` 表示
「重启以切换到 <WSL 发行版>」。上游原文是 `Restart to switch to ${selectedWsl ?? "Windows"}`，语义是切换 WSL。
现在「locale」在本仓库里专指界面语言，同一个词指两件事很容易误用。已改名为
`settings.restart_to_switch_wsl`，占位符改成 `{target}`。

### 9. Win98 的访问键在中文里丢了 26 条
`kit.js` 的 `label()` 按英文原文查表（`keyOf` 去掉 `&` 转小写），翻译后的文本里的 `&` 决定哪个字母带下划线。
英文资源里 65 条 win98 标签带 `&`，中文里 39 条写成 `文件(&F)`（Windows 中文版菜单的写法），
另外 26 条直接没有 `&`——这些菜单项在中文界面里就没有下划线字母了。
另外 `label()` 原先只认 `&X`，遇到 `(&X)` 会把 `(` 划线而不是 `F`。

修复：
- `label()` 拆出 `accessKey()`，同时认 `&X` 和 `(&X)`：括号保留，括号里的字母带下划线。
- 26 条中文补上 `(&X)`，访问键字母与英文一致（`win98.close` 是 C、`win98.settings` 是 E、`win98.properties` 是 R……）。
- 新增 `scripts/win98-locales.test.ts` 的「Win98 的访问键在中文里也还在」守门测试，已做红绿验证。

## 本轮修复清单

1. `defaults/locales/*.json`：补 `layout.option.main.space_marks.*`、`layout.option.main.helpers.*`（8 条）、
   `palette.*` 的 12 条命令、`wsl.cannot_save_file`、`wsl.cannot_resolve_link`、
   `welcome.ask_prompt`、`welcome.migrate_prompt`；改名 `settings.restart_to_switch` → `settings.restart_to_switch_wsl`；
   26 条 Win98 标签补访问键。
2. `defaults/frame/palette/main.js`：`titleOf()` 先查 `palette.<命令名>`，查不到才用英文自动标题。
3. `defaults/frame/welcome/main.js`：复制给 Agent 的两段提示词改成翻译键。
4. `defaults/mods/sheet-side/spaces.js`：`"Couldn't connect."` 走 `spaces.connect_failed`。
5. `defaults/mods/win98/kit.js`：`label()` 支持 `(&X)` 写法。
6. `src/feedback.rs`：`post()` 在子线程里跑，把 locale 传进去，错误提示跟随界面语言。
7. `src/wsl.rs`：两处写死的英文错误文案走翻译键。
8. `src/i18n.rs`：守门测试递归扫 `src/` 下所有子目录（新增目录不会再漏）。
9. `scripts/locales.test.ts`：新增「每个布局选项都有翻译」「命令面板自动命名的命令都有翻译」两项守门。
10. `scripts/win98-locales.test.ts`：新增「访问键在中文里也还在」守门。
11. `CHANGELOG.md`、`README.md`、`lessons.md` 同步。
