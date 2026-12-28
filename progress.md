# 进度日志

## 会话：合并上游最新基线 + 简体中文集成复核（第八轮）

### 已完成

- 获取上游：`3b155aa..b2d1c24` 共 15 个新提交；合并到本地并解决 2 处冲突。
- 新上游界面中文化：`project_mods.*`、`palette.project_*`、`group.Project`、
  `picker.agent/terminal`、`terminal.size_differs` 等。
- 独立审查后修复：协议原因原文、Win98 raw/noAccess/访问键/最佳成绩/机器名、
  Herd 期限哨兵与 ID、更新 pill dismissal、palette 自定义分组与中文分组搜索、
  重命名弹窗、终端重连/结束原因、默认终端标题、detached、相对时间单位、
  Win98 Agent 状态与 DOS 标签、Herd 单复数、热切换 fallback/字体搜索占位符。
- 翻译质量润色：欢迎页、状态计数、外观模式、邀请码、Win98/工作树提示等。
- 门禁：Rust i18n 扫描修复 cfg(test) 截断并扩展 sink；JS fallback 覆盖 label；
  Win98 访问键/raw/键名门禁；Windows worktree 30s 超时。
- 文档：README 补项目 mod、picker 搜索、剪贴板快捷键；CHANGELOG/lessons 更新；
  CHANGELOG 0.1.19–0.1.21 译文。

### 验证记录

- 前一轮基线：Bun 288/288（带 Git sh PATH）；Rust bins 690/690（2 ignored）。
- 本轮 Bun 定向：locales/coverage/palette/picker/win98/settings/tabs/agents 115/115；
  files/machine-add/worktree 61/61；新增测试后继续全量复跑。
- Rust i18n：11/11，连跑 3 轮均通过（含修复后的扫描器）。
- Rust 全量 bins：712 passed / 0 failed / 2 ignored。
- `api_lock`：2 passed / 0 failed / 2 ignored。
- 全量 Bun：298 passed / 0 failed（17 文件，3426 expect）。
- `cargo build --locked`：通过。
- `bun scripts/docs.ts check`：Checked references and CLI examples in 5 pages，通过。
- 端到端：`herdr-app feedback "smoke message"` 在 zh-CN 下输出中文失败提示、en-US
  下输出英文提示（退出码均为 1，临时 home 已清理）；`herdr-app check defaults/mods/picker`
  通过（退出码 0）。
