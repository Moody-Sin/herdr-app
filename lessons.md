# 经验教训

- Windows 上运行 Rust 测试前需要安装 LLVM 并设置 `LIBCLANG_PATH`，否则 `ghostty-sys` 的 bindgen 找不到 `libclang.dll`。
- Windows 下 Bun 测试脚本剥离导入语句时要匹配 `\r?\n`，只匹配 `\n` 会把 CRLF 文件解析成无效 JavaScript。
- 内置 mod 的 `tr()` 在 `translate` 不可用（测试 harness 或旧版应用）时必须自己替换 `{占位符}`，否则会把模板原样渲染出来。
- mod 引擎是 QuickJS，没有 Intl：`toLocaleDateString`/`toLocaleTimeString` 会忽略语言与 options，只按 en-US 输出日期。要按语言显示日期，得自己查词表。
- mod 的模块级常量在加载时求值一次，之后不会重新求值：常量里的 `translate()` 结果在切换语言后仍是旧语言。要即时生效，把常量存成键，在 render 里再翻译。
- 改 `defaults/` 里的 mod 时，改完要用 `new Function(源码)` 解析一遍：批量替换容易多出一个括号，而 Bun 的测试只会在用到该 mod 时才发现。
- 已知缺陷（上游，未修）：mod 引擎里 `Buffer`/TypedArray 的字节到 Rust 时会变空。`deflateSync(new Uint8Array([…]))` 压的是空数据，`Buffer.from("x").toString("hex")` 是空串，`createHash().update(buffer)` 算的是空串的哈希；`inflateSync` 随后报 `incomplete deflate stream`。传字符串则正常。根因在 vendored `llrt_utils` 的 `ObjectBytes` 路径（本仓库不改第三方 git 依赖），所以 `herdr-shell` 的 `llrt_pure_modules_execute_inside_the_shell_runtime` 与 `herdr-app` 的 `kitchen_sink` 在 Windows 上失败。应用自身不使用 `zlib`/`buffer`，用户可见影响为零。
- Windows 上 Git 创建多个 worktree 的 Bun 测试可能超过默认 5 秒；为该测试文件设置 30 秒 Windows 超时，其他平台仍保持 5 秒。
- mod 的 `render()` 里不能新建保留状态（`InputState.new`、`TextareaState.new`、`cx.focus_handle`）：渲染阶段会抛 `cannot run during render`。语言切换这类「重画时状态变了」的需求，要在事件处理器里重建状态，而不是在 `render()` 里。
- Rust 里 `str::match_indices` 传字符串是子串搜索，不是正则；要按正则匹配得用 `regex::Regex::find_iter`。
- `scripts/locales.test.ts` 会扫描 Rust 源码里 `tr("key")` / `translate("key")` 的形状；写这类扫描器时别把这两个名字原样写进源码，否则会被当成翻译键。
- Windows 上 `git config core.autocrlf` 为 true，`docs/commands.md` 在工作区是 CRLF，`bun scripts/docs.ts check` 会误报生成页过期；`just docs-check` 只在 Linux 上跑。
- `settings::get()` 读的是 `thread_local!` 的当前设置。子线程里它是默认值，不是用户选的值：`src/feedback.rs` 的 `post()` 在 `std::thread::spawn` 里跑，之前在那里调 `tr()` 拿到的永远是系统默认语言。要在子线程里显示当前语言，就把 locale 传进去。
- 翻译门禁要查「缺键」，不只查「多键」：`scripts/locales.test.ts` 原来只查资源里有没有没人用的键，于是 `defaults/layouts/main.json` 新增的选项（`space_marks`、`helpers`）在中文界面里一直是英文。布局选项和命令面板的自动标题都按文件推导一遍，才查得出来。
- 命令面板里没有列入 `NAMED`、也没被 `HIDDEN` 隐藏的命令，会用 `titleOf()` 从命令名拼一个英文标题。要给它自己的语言，就在 `defaults/locales/` 里加 `palette.<命令名>`，并让 `titleOf()` 先查表。
