# 经验教训

- Windows 上运行 Rust 测试前需要安装 LLVM 并设置 `LIBCLANG_PATH`，否则 `ghostty-sys` 的 bindgen 找不到 `libclang.dll`。
- Windows 下 Bun 测试脚本剥离导入语句时要匹配 `\r?\n`，只匹配 `\n` 会把 CRLF 文件解析成无效 JavaScript。
- 内置 mod 的 `tr()` 在 `translate` 不可用（测试 harness 或旧版应用）时必须自己替换 `{占位符}`，否则会把模板原样渲染出来。
- mod 引擎是 QuickJS，没有 Intl：`toLocaleDateString`/`toLocaleTimeString` 会忽略语言与 options，只按 en-US 输出日期。要按语言显示日期，得自己查词表。
- mod 的模块级常量在加载时求值一次，之后不会重新求值：常量里的 `translate()` 结果在切换语言后仍是旧语言。要即时生效，把常量存成键，在 render 里再翻译。
- 改 `defaults/` 里的 mod 时，改完要用 `new Function(源码)` 解析一遍：批量替换容易多出一个括号，而 Bun 的测试只会在用到该 mod 时才发现。
- 已知缺陷（上游，未修）：mod 引擎里 `Buffer`/TypedArray 的字节到 Rust 时会变空。`deflateSync(new Uint8Array([…]))` 压的是空数据，`Buffer.from("x").toString("hex")` 是空串，`createHash().update(buffer)` 算的是空串的哈希；`inflateSync` 随后报 `incomplete deflate stream`。传字符串则正常。根因在 vendored `llrt_utils` 的 `ObjectBytes` 路径（本仓库不改第三方 git 依赖），所以 `herdr-shell` 的 `llrt_pure_modules_execute_inside_the_shell_runtime` 与 `herdr-app` 的 `kitchen_sink` 在 Windows 上失败。应用自身不使用 `zlib`/`buffer`，用户可见影响为零。
- Windows 上 Git 创建多个 worktree 的 Bun 测试可能超过默认 5 秒；为该测试文件设置 30 秒 Windows 超时，其他平台仍保持 5 秒。
