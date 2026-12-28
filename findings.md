# 发现与决策 — 第八轮复核（合并上游 b2d1c24）

## 上游差异

- 上游新增 15 个提交（`11ca88f..b2d1c24`），本地原领先 39 个提交。
- 合并冲突仅 `defaults/mods/picker/main.js`、`src/terminal.rs`，已按上游新行为
  与本地 tr/noAccess 机制合并。
- 新增上游界面文案均已本地化：项目 mod 的授权卡片和错误，命令面板 Project
  组与 Open/Close 标题，picker fallback，终端尺寸提示。

## 独立审查发现与修复

### 破坏性/行为问题

1. **协议原文被本地化改写**：机器 `needs_login`/`needs_update` 原因加了反引号、
   改了措辞，破坏 `toast/main.js` 正则与 Agent 读取的协议兼容。已恢复上游格式
   `"{name} needs login; run hc machine login {name}"` 等，并补精确断言。
2. **Win98 用户名称被吞 `&`**：`raw:true` 只跳翻译仍解析访问键。已给用户名称
   加 `noAccess:true`，菜单匹配对这类项只认显式 `access`；数字访问键改由
   `access` 提供并在渲染时下划线。
3. **Win98 菜单访问键/宽度失效**：三个菜单项存的是 `win98.*` 键名而不是译文。
   已改 `tr(...)`，`menuSize` 与 `menu.js` 都拿实际译文；加静态门禁。
4. **其他 Win98/边界**：最佳成绩不再显示 `&`/`( &B )`；机器名单选 raw;
   Herd 期限/更新 dismissal/扫雷选项 ID 换稳定内部值，避免热切语言串值。
5. **用户数据误翻/漏翻**：命令面板第三方 mod 自定义分组保持原样，仅内置分组
   翻译且搜索包含可见译名；终端默认名称 `shell`、`detached`、Win98 状态与
   DOS 标签、相对时间单位全部接入 locale。
6. **热切换**：SSH 兜底提示改函数按渲染取词；设置页切换语言后重建字体搜索
   InputState；常驻 Changes 面板在轮询检测译文变化并重建提交信息 InputState；
   更新 pill 使用稳定 key。

### 翻译质量

- 清理了欢迎页、状态计数、外观/颜色模式、邀请码、Win98 时间/重命名提示、
  工作树提示等生硬直译与语病；补充纯级别名与单数 `Access ends in 1 day`。
- 修复 Rust 漏翻扫描被生产代码内联 `#[cfg(test)]` 截断的缺陷；扩展 sinks 与
  JS `label()` fallback 检查。

## 结论与边界

- 协议/命令错误正文（`{"error":"..."}`、`self.fail`、更新器错误）按既有约定保持
  英文，界面标题与自有说明走译文；外部工具 stderr 保留原样便于排查。
- 默认内置 mod 随应用重写、对应当前版本；文档已澄清只有第三方/克隆 mod 需兼容
  旧版时才必须命名空间导入 `herdr.translate?.`。
