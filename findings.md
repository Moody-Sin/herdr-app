# 发现与决策 — 本轮（合并上游 24 个提交 + 重新本地化）

## 需求

- 检查当前分支与上游最新 `master` 的全部差异。
- 检查本地修改是否造成行为破坏。
- 检查简体中文翻译质量与缺失。
- 全部修复优化。

## 上游差异概况

- 共同基线 `d36da24`。上游领先 24 个提交，本地领先 32 个提交。
- 上游本轮是**大改版**：设置页从单文件 `defaults/frame/settings/main.js`（约 1400 行）拆成
  `main.js`(205) + `pages/{look,keyboard,herd,alerts,updates,privacy}.js` + `store.js` + `ui.js`。
- 上游新增功能：
  - 你的 herd（跨设备云同步、邀请、权限、设备详情页）——`pages/herd.js`(619 行)、`mods/machine-add/herd.js`(390 行)。
  - 系统通知投递（`src/alert.rs`、`NotificationDelivery`、macOS Notification Center）。
  - 设置页设计系统重做（`ui.js` 的 `palette()`、分层 elevation）。
  - Windows 卸载脚本 `distribution/uninstall.ps1`。
- 上游**没有** i18n：`locale` 设置项与 `translate()` mod API 上游没有。
  本地分支保留了它们，合并时这些行无冲突（git 侧），`src/i18n.rs` 完整存活。

## 合并冲突（10 个）

处理原则：**取上游结构，再逐条重新本地化**——
上游改版太深（设置页整体重写），逐块保留本地 `tr()` 包装会破坏上游行为。

| 文件 | 处理 |
|------|------|
| `CHANGELOG.md` | 保留上游 0.1.21 段落 + 本地 `[Unreleased]` 段落 |
| `README.md` | 中文段落 + 上游新增的 Windows 卸载说明（译成中文） |
| `defaults/frame/settings/main.js` | 取上游，重新本地化 |
| `defaults/frame/welcome/main.js` | 取上游（新增 herd 文案），重新本地化 |
| `defaults/mods/machine-add/main.js` | 取上游（新增 herd tab），重新本地化 |
| `defaults/mods/sheet-side/main.js` | 取上游（新增 herd 发现条），重新本地化 |
| `defaults/mods/sheet-side/menus.js` | 取上游（herd 条件菜单），重新本地化 |
| `defaults/mods/sheet-side/spaces.js` | 取上游，重新本地化 |
| `defaults/mods/spaces/main.js` | 取上游，重新本地化 |
| `scripts/settings.test.ts` | 取上游（测试框架从 `new Function` 改为 `mock.module`），重新本地化 |

## 本轮修复

### 1. 上游重写的界面全部重新本地化（107 条新键）

- `defaults/frame/settings/`：`main.js`、`ui.js`、`store.js`、`pages/*.js` 全部接入 `tr()`。
- `defaults/frame/welcome/main.js`、`defaults/mods/machine-add/{main,herd}.js`、
  `defaults/mods/sheet-side/{main,menus,spaces}.js`、`defaults/mods/spaces/main.js`。
- `src/alert.rs` 的系统通知测试文案。
- 翻译资源从 934 键增至 1041 键。

### 2. 上游删掉了布局选项的翻译

上游重写设置页时把 `layout.option.<布局>.<选项>.label` 的翻译整块删了，
只留英文字面量。已重新接上（`pages/look.js` 的 `layoutOptionRows`）。

### 3. `segmented()` 的元素 id 不能用译文

上游的 `segmented()` 用 `${id}-${label}` 做元素 id。上游本地的写法是
`[null, "settings.system", "system"]`，第三项给 id 一个稳定的短名。
已恢复第三项（`system`/`light`/`dark`、`auto`/`notify`/`off`、`in_app`/`system`）。

### 4. `item.label === "Color"` 的脆弱判断

上游的 `sheet-side/menus.js` 用菜单项的**文案**判断是不是颜色项。
翻译后文案变了，颜色子菜单就不出现。已改回用 `id: "color"` 标记。

### 5. 括号不平衡（合并中自己引入的）

把英文字面量换成 `tr("key", "English")` 时，`tr(` 多一个左括号，
链式调用末尾就得多一个右括号。少一个不会在当场报错，只在文件后面报一个
莫名其妙的 `')' expected`，位置离出错处很远。

### 6. 上游测试文件把 `\r?\n` 改回 `\n`

上游的 `scripts/machine-add.test.ts`、`scripts/tabs.test.ts` 里
`replace(/^import .*;\n/gm, "")` 只匹配 LF，Windows 上 CRLF 文件解析失败。
已改回 `\r?\n`。

### 7. `scripts/settings.test.ts` 的 `herdr` mock 缺 `translate`

上游重写测试框架时用 `mock.module("herdr", ...)`，没有 `translate`。
已补上（用 `defaults/locales/en-US.json`）。

### 8. `scripts/files.test.ts` 切片漏了 `tr` 助手（**合并前就有的缺陷**）

`source.slice(...)` 取出的被测代码上面的 `tr` 助手不在切片里，
测试报 `tr is not defined`。已把助手一起切进去，并传入 `translate`。
（这是合并前 `master` 上就存在的失败，本轮顺手修掉。）

### 9. `scripts/files.test.ts` 在 Windows 上超时

该文件的测试每个目录起一个 shell，Windows 上慢。已按 `lessons.md` 的既有做法
把该文件的默认超时设为 30 秒（Windows）/ 5 秒（其他）。

### 10. Rust 侧英文扫描漏掉了系统通知

`src/i18n.rs` 的守门测试的 sink 列表没有 `title:` / `body:`，
`src/alert.rs` 的两条通知文案漏网。已补进 sink 列表并本地化。
（`window.rs` 里上游自带的 JS 测试夹具会被误报，已加排除。）

## 新增守门测试

- `the_alerts_settings_render_in_simplified_chinese`
- `the_privacy_settings_render_in_simplified_chinese`
- 抽出 `chinese_module()` / `chinese_settings_section()` 两个助手，
  四个中文渲染测试共用。

## 验证结果

| 测试 | 结果 |
|------|------|
| Bun 全量（18 个文件） | 290 通过 / 0 失败 / 3348 断言 |
| Rust `herdr-app` | 680 通过 / 0 失败 / 2 忽略 |
| Rust `herdr-shell` | 705 通过 / 21 失败（Windows 路径/符号链接限制，与合并前一致） |
| `scripts/api-lock.test.ts` | 46 通过 / 0 失败 |
| 翻译专项（3 个文件） | 11 通过 / 0 失败 |
| `git diff --check` | 无空白错误 |
