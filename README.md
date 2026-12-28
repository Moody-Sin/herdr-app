# Herdr（简体中文集成版）

Herdr 是一个面向终端与编码 Agent 的桌面应用。把工作放进空间（space），一眼看出哪些 Agent 在等你，关上窗口后终端仍在运行。

本仓库在 [herdrdev/herdr-app](https://github.com/herdrdev/herdr-app) 的源码基础上维护**简体中文界面集成**，属于个人维护的本地化分支。

## 与上游的关系

- 上游项目：[herdrdev/herdr-app](https://github.com/herdrdev/herdr-app)，由上游维护者开发与发布。
- 本仓库是独立维护的简体中文集成分支，**不是上游官方仓库**，也不代表上游团队的立场、计划或质量承诺。
- 本仓库**不与上游建立同步维护关系，也不向上游提交或推送 PR**。中文相关改动只存在于本仓库。
- 本仓库不发布安装包，也不接管上游的下载域名、更新服务或签名流程。上游发布页上的安装包是**上游原版（英文界面）**，其中不包含本仓库的中文改动。要使用中文界面，请按下文从本仓库源码构建。
- 上游代码按其原有许可证授权（见 [LICENSE](LICENSE) 与 [THIRD-PARTY-NOTICES](THIRD-PARTY-NOTICES)）。本仓库的本地化改动同样遵循该许可证。

## 本仓库的改动

- 内置界面支持英文与简体中文切换，未设置时默认跟随系统语言（简体中文系统默认简体中文，其余系统回退英文）。
- 界面语言在设置中选择，写入 `settings.json` 的 `locale`（`en-US` 或 `zh-CN`）；未设置或值无效时跟随系统语言。
- 内置翻译资源随应用构建，不联网、不需要额外下载。
- 只翻译应用自己的界面文案。终端输出、Agent 名称、仓库内容、文件路径，以及你自己写的 mod 文案不受影响。
- 命令 ID、参数、配置键、布局与 mod 的文件格式保持与上游一致，现有用户数据继续可用。

## 安装

本仓库不提供预编译安装包，需从源码构建（见下文「从源码构建」）。上游原版安装包请前往上游项目获取；那是不含中文改动的英文版本。

## 使用

### 找到你的工作

一个**空间**承载一台设备上的工作，通常是一个仓库。每个空间有若干**标签页**，标签页可以拆成多个**窗格**，把终端或 mod 面板并排放置。

未命名的空间跟随其第一个终端的目录。需要长期保留的标签，再给它命名。新标签页从当前聚焦终端的目录开始。

Agent 侧栏把各空间的 Agent 汇总成一个列表，也包括由其他 Agent 启动的 worker。会上报状态的 Agent 显示为：

- **工作中**：仍在忙。
- **受阻**：在等你。
- **完成**：你看向别处时完成了。
- **空闲**：没有在干活，或已看过的完成 Agent。

在 Windows 上，从 **设置 → 应用 → 已安装的应用** 卸载 Herdr。
你的设置、mod 与 herdr-core 会保留（要一并删除 herdr-core，请先关闭终端，再删掉 `%LOCALAPPDATA%\Programs\herdr-core`）。

点击 Agent 即可查看。没有窗格的 worker 会在当前标签页之上以 **peek** 方式打开。想让它与其他工作并排，就把它保留为标签页。按住 Ctrl 点击终端文本里的活动终端地址可以 peek，macOS 上用 Cmd 点击。

`t7` 这样的地址表示与显示它的终端在同一台设备上的终端；`vps/t7` 表示另一台设备上的。

窗口负责编排终端，核心（herdr-core）负责运行它们。关闭窗口不会终止终端；关闭窗格或标签页才会结束其中的终端。重启或核心崩溃后，保留下来的窗格会回到最后的目录。会告知终端如何恢复自身的程序（[OSC 7577](https://www.superlogical.com/rex/docs/build/program-resume)，例如 pi）会在原处重新启动；其他窗格会得到一个全新的 shell。

### 在另一台设备上工作

在 设置 → 设备（Settings → Machines）或侧栏的「添加设备」中加入 SSH 设备。可以从 SSH 配置中选择主机，或直接输入 SSH 的连接方式。该设备上的空间把终端运行在那台设备上，而不是你的电脑上。

每台设备在自己的核心里保存空间、标签页和拆分结构。已连接的屏幕共享该结构和实时终端，但各自保留焦点与缩放。只要远端设备和核心仍在运行，本窗口关闭或笔记本休眠都不会中断远端工作。

### 个性化

打开命令面板按名称查找操作，或打开设置调整字体、颜色、声音等偏好。

设置 → 外观还可以调整终端行高、字符宽度和滚动速度；默认都是 100%。布局可以用 `terminal_line_height`（0.8–2）、`terminal_cell_width`（0.8–2）和 `terminal_scroll_speed`（0.1–5）覆盖它们。内置布局有 Herdr、Terminals 和 Herdr 98。

跳转到标签页的选择器可以按空间、标签页、程序、窗格、终端与子 Agent 的名称或标题搜索，多个关键词可以任意顺序匹配。

**布局**决定窗口如何排布；**mod** 是绘制面板、菜单与对话框的小型 JavaScript 程序。修改内置布局或 mod 的结构或代码前，先复制一份：你的副本归你所有，Herdr 启动时会更新内置版本。

本地 Git 项目还可以在主检出的 `.herdr/mods/<name>/main.js` 提供项目 mod；Herdr 会先询问是否把它复制到应用目录并运行，源文件变化后会再次确认。项目 mod 只在该项目的空间里出现，离开项目时浮动视图会隐藏，返回后恢复。

保存个人布局、mod 或按键文件后窗口会重新加载。编辑出错时保留上一个可用版本并报告错误。

Ctrl+Shift+P 显示所有命令及其按键（macOS 为 Cmd+Shift+P）。可以在 `keys.json` 中修改任意按键；格式见 [mod 指南的按键一节](defaults/AGENTS.md#keys-keysjson)，包括带类型的命名命令参数所用的 JSON 对象写法。

绑定到 `terminal.copy` 与 `terminal.paste` 的终端快捷键，在输入框和可选择的 mod 文本中也会优先复制、粘贴；`global`、`layout` 或 `mod` 的自定义绑定可以覆盖它。

macOS 上 Cmd+A 选中终端的整屏与回滚内容，可直接 Cmd+C。在 vim 等备用屏应用中只选中当前屏幕。Linux 和 Windows 保留 Ctrl+A 给 shell；需要时可在 `keys.json` 中绑定 `terminal.select_all`。

[布局与 mod](docs/mods.md) · [命令](docs/commands.md)

### 更新与隐私

从源码构建的版本不会自我更新。上游发行版会自行检查与下载更新；本仓库不参与该流程。

设置 → 更新可以选择「自动」「仅通知」或「关闭」。自动模式每小时检查、下载更新，并在退出或重启时安装；仅通知模式每小时检查，由你决定何时下载和重启；关闭模式只在你点击「立即检查」时检查。更新过程中终端会继续运行。
包管理器可以设置 `HERDR_APP_NO_UPDATE=1` 来禁用应用内更新。
在 macOS 上，从 Finder 或 Dock 启动不会继承 shell 环境变量。在 `settings.json` 中设置 `"updates": "off"` 可以关闭图形界面启动（含 Homebrew cask）的自动更新。
安装选择性更新后会打开「更新说明」，也可以从命令面板打开。
从源码构建的版本不会自我更新。

发行版的用量遥测默认开启，可在 设置 → 隐私 关闭。mod 是受信任的代码，不是沙箱扩展；安装他人的 mod 前请阅读[安全与隐私](docs/security.md)。

设置 → 提醒 可以选择通知的显示位置：「应用内」用角落的提示条，「系统」交给操作系统的通知中心（macOS 上首次会询问权限）。两种方式都有测试通知可发。

### 你的 Herd

上游新增了「你的 Herd」：用端到端加密把你的电脑和手机连在一起，不用 SSH 配置就能访问同一批空间。设置 → 你的 Herd 里可以看连接状态、邀请新设备、限制某台设备能访问哪些机器，也可以设一个有效期。在 设置 → 隐私 旁边的「添加设备」对话框里可以切换「你的 Herd」与「通过 SSH」两个页签。

### 给 Agent 使用

```sh
herdr-app --skill
```

打印驱动窗口的 Agent 指南。herdr-core 的 skill 会指向这里。用 herdr-core 运行与协调程序，用本应用改变你看到的内容。

```sh
herdr-app ls
herdr-app status
herdr-app commands
```

前两条查看已打开的窗口；命令列表在无窗口时也可用。参数说明见[命令参考](docs/commands.md)。

## 从源码构建

克隆本仓库并包含子模块，使用 Rust 1.95.0 与 Zig 0.16.0（与 [CI](.github/workflows/ci.yml) 一致）。Linux 还需要该 workflow 中列出的开发包。

```sh
git clone --recurse-submodules <本仓库地址>
cd herdr-app
just build
just test
just install
```

安装 [just](https://github.com/casey/just) 以使用这些配方。平台安装器会构建发布版本并把应用装到桌面。Linux 上它链接到当前检出目录，请保留该目录。装好后退出并重新打开 Herdr 才会用上新构建。

文档检查还需要 [Bun](https://bun.sh)：`just docs-check` 检查生成的页面与 CLI 示例，`just docs-generate` 刷新参考页面。

### 语言资源与检查

界面文案位于 `defaults/locales/en-US.json` 与 `defaults/locales/zh-CN.json`，两者的键、占位符必须互相一致，且每个键都要被界面用到：

```sh
bun test scripts/locales.test.ts scripts/locale-coverage.test.ts scripts/win98-locales.test.ts
```

`locale-coverage.test.ts` 扫描内置界面里漏翻译的硬编码英文；`win98-locales.test.ts` 扫描 Win98 布局里的标签和访问键（中文写成 `文件(&F)`，`&` 不能丢）。`locales.test.ts` 还按 `defaults/layouts/*.json` 和 `src/commands.rs` 反推该有的键：布局选项与命令面板里自动命名的命令，缺一个键就会在中文界面里露出英文。Rust 侧由 `cargo test --package=herdr-app the_rust_side_shows_no_english_of_its_own` 把关：原生界面里的英文文案必须走翻译键。

### 对比绘制改动

在 Windows、Linux 或 macOS 上对比绘制表现时，用相同固定负载分别运行两个构建：

```sh
python scripts/bench.py --bin <应用可执行文件> --set spinners --seconds 20
```

运行器需要 `hc` 在 PATH 中，并使用启动它的 Python。它会打印一个带运行设置、计数器与结果的独立产物目录，然后停掉自己的应用、终端与核心。每个集合都使用 Python 固定装置程序；默认集合的 TUI 负载取代了历史上的 `btop` 测量。`--only spinners` 只测安静的本地 spinner 场景；`--set titles` 在主布局上运行八个标题带前缀旋转的 Agent。保持窗口可见、显示器不休眠，并对比相同的窗口活动与显示设置；非活动窗口可能以更低频率绘制。Windows 在每个测量边界记录可见性、前台活动与显示刷新率，其他平台标记为不可用；可见性不能证明遮挡关系。绘制次数是窗口渲染调用次数。渲染到绘制耗时在场景最终化、后端绘制、上传与呈现之前停止，与操作系统进程 CPU 时间是两回事；两者都不衡量物理呈现或 FPS HUD 推导出的 MAX FPS。

`python scripts/bench_compare.py ghostty --root <产物目录>` 会复用一次运行的假 Agent 做 macOS 对比。基准检查：`python -m unittest discover -s scripts -p test_bench.py`。

## 参与贡献

本仓库只维护简体中文集成，不接受上游 PR 流程。针对上游功能、缺陷与 mod API 的反馈请提交到[上游项目](https://github.com/herdrdev/herdr-app)；针对本仓库中文界面的问题请在本仓库提出。
