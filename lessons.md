# 经验教训

- Windows 上运行 Rust 测试前需要安装 LLVM 并设置 `LIBCLANG_PATH`，否则 `ghostty-sys` 的 bindgen 找不到 `libclang.dll`。
- Windows 下 Bun 测试脚本剥离导入语句时要匹配 `\r?\n`，只匹配 `\n` 会把 CRLF 文件解析成无效 JavaScript。
- 内置 mod 的 `tr()` 在 `translate` 不可用（测试 harness 或旧版应用）时必须自己替换 `{占位符}`，否则会把模板原样渲染出来。
