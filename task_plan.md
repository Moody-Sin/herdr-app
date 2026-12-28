# 任务计划：合并上游最新基线 + 简体中文集成复核（第八轮）

## 目标

合并上游 `upstream/master` 的新改动，独立复核本地修改是否造成行为破坏，检查并
修复简体中文翻译的质量与缺失，完成验证与交付。

## 当前状态

完成。

## 阶段 1：上游差异与合并

- [x] `git fetch upstream`：上游从 `3b155aa` 前进到 `b2d1c24`（15 个新提交，
      包括项目空间 mod、picker 按窗格/终端/子 Agent 名称搜索、标签查找、
      剪贴板快捷键、终端/语法/性能修复等）。
- [x] 合并 `upstream/master`，解决 `defaults/mods/picker/main.js` 与
      `src/terminal.rs` 冲突，保留上游新行为并接回本地翻译机制。
- [x] 新上游界面本地化：项目 mod 授权卡片/错误与保留提示、命令面板项目分组
      与打开/关闭标题、picker 默认终端/Agent 标签、终端尺寸不一致提示。

## 阶段 2：独立审查与修复

### 行为/协议边界

- [x] 恢复机器登录/更新原因的英文协议原文（含设备名、无 Markdown 装饰），
      设备登录 toast 的专用标题与复制命令按钮重新可用。
- [x] Win98 `raw: true` 用户名称增加 `noAccess`，菜单访问键只读显式 `access`；
      开始菜单编号访问键、菜单宽度与实际译文恢复。
- [x] Win98 最佳成绩使用纯级别名，不再带访问键；新建空间/运行对话框的机器名
      使用 raw/noAccess，避免被当内置标签翻译。
- [x] Herd 到期哨兵改为内部 `none`，选项与 Win98 扫雷选项使用稳定元素 ID。
- [x] 更新提示条 dismissal 使用语言无关的结构化键，切语言后不会重新弹出。
- [x] 命令面板只翻译内置分组，第三方 mod 分组原样显示；搜索同时匹配本地化
      分组名。
- [x] 重命名弹窗、终端重连/退出原因、默认终端标题、分离 HEAD、Win98 状态与
      DOS 标签、相对时间单位接入中文。
- [x] Python/JS 模块作用域提前求值的 SSH 兜底提示改为按渲染求值；设置页切换
      语言后重建字体搜索 InputState。
- [x] Herd 到期提示恢复英文正确单复数。

### 门禁与测试

- [x] Rust i18n 扫描不再被生产代码中的 `#[cfg(test)]` 辅助函数提前截断，并新增
      `ensure!`/`bail!`/`.context(`/`hint:` sink。
- [x] JS 门禁覆盖 `label()` 的 key 存在性与 fallback 一致性。
- [x] Win98 回归测试：raw 保留 `&`、菜单访问键来自译文/显式编号、无键字面量。
- [x] worktree 脚本测试补 Windows 30 秒超时；补终端结束原因/更新提示稳定性/
      英文状态与 mod 分组测试。

## 阶段 3：验证

- [x] Rust i18n 门禁：11/11，连跑 3 轮均通过
- [x] Rust `herdr-app --bins` 全量：712 passed / 0 failed / 2 ignored
- [x] `api_lock`：2 passed / 0 failed / 2 ignored
- [x] Bun `test:scripts` 全量（含 `sh` 的 PATH）：298 passed / 0 failed
- [x] `cargo build --locked`：通过
- [x] `bun scripts/docs.ts check`：5 个页面通过
- [x] CLI 冒烟：`feedback` 在 zh-CN/en-US 分别输出对应语言，`check defaults/mods/picker` 通过

## 关键决策

- 协议与命令错误正文保持英文：Agent 会解析 `{"error": "..."}`；只在人界面展示
  译文标题与本地化说明，不把协议串翻译。
- 上游正式发布说明的历史英文条目属于归档内容；本轮翻译了当前及近期
  0.1.19–0.1.21 节，更新说明界面文字保持中文化。
- 随应用发布的默认 mod 与当前应用版本绑定；第三方/克隆 mod 如需在旧版 Herdr
  加载，按文档使用命名空间导入并回退。
