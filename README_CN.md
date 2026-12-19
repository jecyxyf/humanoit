# Humanoit 中文指南

Humanoit 是一款在浏览器里使用的 3D 角色编辑器。你可以调整体型和五官、梳理头发、制作服装、设置姿势和播放动画。将角色保存为 `.humanoit` 项目后，可以继续编辑，也可以导出 GLB、OBJ、测量表或预览图。

[英文说明](README.md) · [编辑器指南](docs/editor.md) · [原作者仓库](https://github.com/azakhary/humanoit) · [中文开发仓库](https://github.com/jecyxyf/humanoit)

> 中文分支默认使用简体中文。下文保留英文按钮名，方便对照原版。

## 切换语言

在首页“关于 Humanoit”旁的下拉框选择“简体中文”或“English”。进入编辑器后，也可以在 **设置 → 常规 → 编辑器 → 界面语言** 中选择语言，再点 **保存**。切换不需要重新加载角色。选择会保存在当前浏览器中，同一地址下次打开时继续使用。浏览器禁止存储时，首页选择只在当前页面生效。

语言设置不写入角色项目。项目名、文件名和输入内容保持原样。缺少译文时显示英文原文。

## 目录结构

日常开发主要看三个目录。网页界面和 3D 编辑功能在 `src/`，本机程序在 `companion/`，资源下载、转换等功能在 `services/`。

### 仓库根目录

```text
humanoit/
├── src/                 浏览器端源码，详细结构见下方
├── companion/           本机程序，负责安装、连接授权和更新
├── services/            角色资源、项目文件、布料计算和外部服务接口
├── mcp/                 AI 助手连接编辑器的本机服务
├── public/              网页使用的图标、预览图和授权声明等静态文件
├── scripts/             启动、资源处理、构建和检查脚本
│   ├── start-editor.mjs 本地网页启动脚本
│   ├── cloth-bake/      布料模拟环境和计算脚本
│   └── qa/              浏览器界面、导出等功能的检查脚本
├── deploy/              网页托管和发布工具
├── tests/               按功能划分的自动化测试
├── docs/                使用说明、部署指南和示例图片
├── skills/              AI 助手使用的角色编辑与检查指南
├── .github/             自动检查流程、问题和合并请求模板
├── index.html           首页和项目选择入口
├── editor.html          直接进入编辑器的入口
├── body-preview.html    身体预览入口
├── face.html            将旧版面部编辑链接转到当前编辑器
├── face-lab.html        面部实验页面
├── lab.html             身体实验页面
├── package.json         依赖和 npm 命令
├── package-lock.json    锁定依赖版本
├── vite.config.js       开发服务器和构建配置
├── AGENTS.md            协作与资源管理规则
├── CONTRIBUTING.md      贡献指南
├── README.md            英文说明
├── README_CN.md         中文说明
├── LICENSE              项目代码许可证
└── LICENSES.md          第三方组件和资源的授权说明
```

### 浏览器端源码

```text
src/
├── start.js             根据页面入口加载工作区和角色数据
├── i18n/                中英文切换和按功能划分的简体中文词条
├── app/                 编辑器界面与操作逻辑
│   ├── editor.js        打开项目、编辑、撤销、重做和保存
│   ├── frame.js         主界面布局与左侧功能栏
│   ├── shell.js         工具面板、预设列表与界面刷新
│   ├── ui.js            按钮、滑块、下拉框等通用控件
│   ├── nixie/           项目栏、项目选择窗口和界面组件
│   ├── settings/        设置窗口、各设置页和保存逻辑
│   ├── preferences.js   浏览器偏好设置
│   ├── runtime.js       加载角色预设和计算模型
│   ├── storage.js       项目打包、读取和本地存储
│   └── export.js        模型、贴图和测量数据导出
├── platform/            浏览器、本机程序与文件系统之间的接口
│   └── web/             连接 Companion、读取资源包、访问项目目录
├── epic/                MetaHuman 体型、尺寸与形状计算
├── body/                Momentum 人体模型和参数
├── head/                头部形状、五官雕刻与表情
├── portrait/            眼睛、眉毛、妆容和面部材质
├── lips/                唇部形状与纹理
├── extremities/         手、脚、手指和脚趾
├── hair-studio/         发型与发束编辑
├── skin/                皮肤材质和预览
├── clothing/            服装编辑、纸样和缝合
├── wardrobe/            服装导入、穿戴与贴合
├── skirt/               裙装形状与贴合
├── posing/              姿势、关节和动作修正
├── rig/                 骨骼绑定、蒙皮与动画导出
├── motion/              动作片段与播放
├── dynamics/            接触、受力与动态效果
├── studio/              Three.js 场景、相机、灯光和渲染
├── conform/             导入网格和扫描模型的对齐与拟合
├── precision/           面部精细调整和参考点
├── survey/              身体测量、截面和比例校正
├── dna/                 角色 DNA 文件的读写
├── assembly/            从 DNA 数据还原网格与骨骼
├── state/               身体与面部参数文件的读写
├── content/             内置角色、配饰和素材库定义
├── presets/             角色预设加载
├── math/                网格数学计算
├── wizard/              新建角色向导
└── automation/          AI 助手可调用的编辑器操作与权限检查
```

### 从哪里开始读代码

| 想了解的功能 | 代码入口 |
| --- | --- |
| 打开编辑器 | [页面启动](src/start.js) → [网页工作区](src/platform/web/start.js) → [主编辑器](src/app/editor.js) |
| 调整体型后如何显示 | [角色参数](src/app/models.js) → [体型计算](src/epic/index.js) → [场景渲染](src/studio/stage.js) |
| 连接本机程序 | [连接窗口](src/app/companion-dialog.js) → [浏览器连接逻辑](src/platform/web/companion.js) → [本机服务](companion/server.mjs) |
| 下载角色资源 | [安装窗口](src/app/character-setup.js) → [角色资源清单](services/character-catalog.mjs) → [安装与转换](services/character-install.mjs) |
| 查找界面文字 | [项目选择窗口](src/app/nixie/project-dialogs.js)、[功能栏](src/app/frame.js)、[设置页](src/app/settings/pages.js)、[新建角色向导](src/wizard/Wizard.jsx) |

## 克隆与启动

请准备 Git、Node.js 22.12 或更高版本，以及桌面版 Chrome 或 Edge。

中文开发分支发布后，在准备存放项目的目录中执行以下命令。指定 `feature/zh-CN` 可以直接进入该分支，`humanoit-cn` 是新建的本地目录名。

```sh
git clone --branch feature/zh-CN https://github.com/jecyxyf/humanoit.git humanoit-cn
cd humanoit-cn
npm ci
npm run dev
```

在浏览器地址栏输入 `http://127.0.0.1:5848/editor`。若当前电脑已经在运行另一个副本，可以改用 `npm run dev -- --port 5850`，并将网址中的端口改为 `5850`。

### 首次打开角色

1. **启动 Companion。** 如果页面已显示 **Companion is running**，直接进入下一步。否则查看 **Show command**，确认命令来自你信任的本机编辑器后，在第二个终端运行并保持窗口开启。
2. **授权连接。** 在自己的电脑上勾选 **记住此连接**，点击 **连接**，在弹窗中核对编辑器地址，再点 **允许连接**。下次用同一浏览器配置打开同一地址时，编辑器会自动验证已保存的授权。共用电脑可以取消勾选，只在本次会话中使用。
3. **准备资源。** 查看 **Editor files** 列出的文件和使用条款，同意后点击 **Download**。首次下载最多约 186 MB，安装程序和缺少的运行工具另计。
4. **保存项目。** 通过 **Open** 或 **Save As** 选择项目目录。建议先保存可编辑的 `.humanoit` 文件，再导出模型。

角色资源和工具默认保存在 `~/Humanoit/`，可通过 `HUMANOIT_HOME` 指定其他位置。重新克隆代码不会复制这些资源，也不会复制个人项目。详见 [Companion 文件位置](docs/companion.md#where-companion-keeps-files)。

### 使用内置 Agent

1. 在编辑器右侧 **属性** 旁点击 **Agent**。页面自动加载可用模型，无需在设置中填写中转站信息，也无需启用 MCP。
2. 输入框底栏从左到右依次是工具权限、执行模式、模型选择和发送按钮。点击模型名可搜索、刷新和切换模型。列表包含服务商返回的全部模型 ID，请选择支持对话和工具调用的模型。
3. 按 Enter 发送消息，Shift+Enter 换行。对话和临时选择的模型只保留在当前页面，刷新后清空。

| 工具权限 | 用途 |
| --- | --- |
| 仅聊天 | 通过 `POST /chat/completions` 发送对话，不提供编辑器工具。 |
| 编辑器工具 | 提供 10 个常用命令，可以读取参数、调整滑块和颜色、切换预览等。 |
| 全部工具 | 默认权限。提供 50 个命令，包含项目文件、截图、拟合、服装和新建角色向导。需要更多上下文空间。 |

操作角色需要支持工具调用的模型，查看图片还需要模型支持视觉输入。选择 **编辑器工具** 或 **全部工具** 后，在输入框下方选择执行模式。

- **自动** 为默认模式。Agent 直接执行当前工具范围内的操作，包括切换到自动时正在等待确认的那一步。选择 **全部工具** 时，还可能读写已授权的项目文件、发送图片或触发已授权的付费生成。可以随时切换为手动，或点击 **停止回复** 中止本轮操作。
- **手动** 允许模型读取角色参数，修改、文件访问和发送图片前会显示确认卡片。切换工具权限会保留所选的执行模式。

点击右上角白色 **＋** 新建对话，会清除本页的聊天记录、草稿和模型对话上下文，解除向导关联，并恢复 **全部工具** 和 **自动**。所选模型和已完成的角色修改会保留。回复进行中请先点击 **停止回复**。

从新建角色向导点击 **内置 Agent** 可以关联当前向导，再发送消息继续。向导里的人工审核步骤仍然有效，Nano Banana 和 Tripo 仍需单独配置和授权。

#### 管理员配置中转站

在运行 Humanoit 网页服务的主机上，用服务账户创建 `~/Humanoit/agent.json`，仅允许该账户读写（Linux 和 macOS 可用 `chmod 600 ~/Humanoit/agent.json`）。也可以用环境变量 `HUMANOIT_AGENT_CONFIG` 指定仓库和网站发布目录以外的配置文件。

```json
{
  "baseURL": "https://relay.example/v1",
  "apiKey": "<实际密钥>",
  "defaultModel": "<可选的默认模型 ID>",
  "allowedOrigins": ["https://editor.example", "http://127.0.0.1:5848"]
}
```

网页服务使用 OpenAI 兼容的 `GET /models` 和 `POST /chat/completions` 接口。`baseURL` 只填域名和协议时会自动补上 `/v1`。省略 `defaultModel` 时由用户选择。修改文件后，下次请求会读取新配置，无需重新构建。可在聊天页刷新模型列表。

`allowedOrigins` 填写浏览器访问编辑器的完整来源，包括协议、主机和非默认端口，不带路径或末尾斜杠。省略时只接受本机来源。局域网访问请使用 HTTPS。网页服务保管地址和密钥，模型列表接口只返回模型 ID 和默认选择。来源检查无法验证用户身份，能访问服务的访客会共享中转站额度，请只向可信网络开放，或在入口设置身份验证。

### 常见问题

| 现象 | 检查方法 |
| --- | --- |
| 页面提示 **Couldn’t connect** | 在同一台电脑打开 `http://127.0.0.1:5868/`。显示 **Ready to connect** 表示 Companion 已启动，再回到编辑器连接。 |
| 每次打开都要确认连接 | 在 **设置 → 集成 → Companion** 检查 **记住此连接**。使用相同的协议、地址和端口，并保持 Companion 运行。清除网站数据或断开连接后需要重新授权。浏览器如已阻止访问本机应用，需先在网站设置中允许。 |
| Orca 中能打开网页，但 Companion 返回 403 | 检查地址栏。如果是 `*.orca.localhost`，请直接复制 `http://127.0.0.1:5848/editor` 到 Chrome 地址栏。默认配置只允许指定的本机地址连接。 |
| 角色文件缺失 | 打开 **Settings → Integrations → Packages → Set up editor files**，查看缺少的文件和条款。 |

## 如何同步原版并保留汉化

这里有两个远程仓库和两个本地分支。Git 不会自动同步新版。平时只在 `feature/zh-CN` 上改中文，每次升级都把原版的更新合进来。

| 名称 | 类型 | 用途 |
| --- | --- | --- |
| `upstream` | 远程仓库 | 原作者的 `azakhary/humanoit`，从这里获取新版 |
| `origin` | 远程仓库 | 自己的 `jecyxyf/humanoit`，保存原版和汉化分支 |
| `main` | 本地分支 | 跟踪 `upstream/main`，只保留原版 |
| `feature/zh-CN` | 本地分支 | 保留中文文档、翻译和语言切换功能的改动 |

### 新克隆后配置一次

按上面的命令克隆时，Git 会创建 `origin` 和本地中文分支。原工作目录里的 `upstream` 配置不会随代码复制。进入新目录后执行以下命令，已经配置好的工作目录可跳过。

```sh
git remote add upstream https://github.com/azakhary/humanoit.git
git fetch upstream
git branch --track main upstream/main
git config --local remote.pushDefault origin
```

如果本地已有 `main`，把第三行换成 `git branch --set-upstream-to=upstream/main main`。用 `git remote -v` 查看仓库地址，用 `git branch -vv` 查看分支跟踪关系。

### 原作者发布新版后

先在中文分支提交手头的修改，确认 `git status --short` 没有输出。以下步骤假设本地中文分支已经包含自己 Fork 上的最新改动。

```sh
git fetch upstream
git switch main
git merge --ff-only upstream/main
git switch feature/zh-CN
git merge main
```

第一次合并只允许 `main` 沿着原版历史前进。如果 Git 提示无法快进，先停下来检查 `main` 是否混入了自己的提交。第二次合并会保留汉化提交，并把原版的新内容带进中文分支。

例如，原作者新增一个按钮时，已有翻译通常能保留，新按钮需要补译。如果双方都改了同一段菜单代码，就可能发生冲突。此时要对照新版功能和已有译文处理冲突，也可以用 `git merge --abort` 取消正在进行的合并。

合并后运行 `npm ci`、`npm run test:public` 和 `npm run build:web`，再打开编辑器检查主要功能和新增文案。确认无误后，分别更新自己 Fork 的两个分支。

```sh
git push origin main
git push origin feature/zh-CN
```

把中文词条集中放在独立的语言文件中，可以减少以后和原版代码的冲突。即使合并成功，也要检查新增的英文、按钮行为和界面布局。

## 开发与检查

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 构建并启动本机网页。修改源码后需要重新构建。 |
| `npm run build:web` | 将网页和 Companion 安装包构建到 `output/web/`。 |
| `npm run test:public` | 运行无需本机角色资源的测试。 |
| `npm test` | 运行完整测试集，部分测试需要本机资源。 |
| `npm run packages:audit -- --source-only` | 提交前检查源码中是否混入已知的受限资源。 |

维护译文时，在 [src/i18n/](src/i18n/) 对应模块中用英文原文匹配中文。通用词条放在 `common.js`，启动和项目选择放在 `startup.js`。界面标签和内部标识分开处理。例如 [功能栏](src/app/frame.js) 显示“身体”，传给程序的标识仍为 `Body`。用户填写的名称和原样复制的内容用 `translate="no"` 保护。不要根据翻译后的标签判断按钮功能。

运行 `node --test tests/app/language.test.mjs` 检查语言切换和回退。在 `npm run build:web` 后运行 `node tests/app/language.browser.mjs`，可用 Chrome 检查首页、模板搜索、语言记忆和窄屏布局。

## 联网与授权

基础编辑、渲染和项目保存都在本机完成，无需 AI 账号。首次准备资源会从发布方下载文件。使用 Google 或 Tripo 在线生成时，所选图片和提示词会发送到对应服务，可能产生费用。

Humanoit 由 [Avetis Zakharyan](AUTHORS) 创建并维护，原创代码和文档采用 [MIT 许可证](LICENSE)。模型、贴图和其他第三方资源各有使用条款。请勿将私有项目、密钥或未经许可的资源提交到 Git。详见 [资源包说明](docs/packages.md) 和 [授权清单](LICENSES.md)。
