# 项目独立页面与后台改造方案

> 状态：方案已定稿（2026-11-12），所有决策已拍板，可直接按第 6、7 节执行。本文是设计文档，未改动业务代码。
> 依据：[AI 项目上下文速览](2026-11-12-ai-project-context.md)、[后台改造计划](2026-11-08-admin-overhaul-plan.md)（D1–D4），以及对当前代码的逐文件核对。
> 关系：11-08 计划中的 D1（札记合并）、D3（纸张风）、D4（导航重组）继续有效；它对「项目详情四分区」的设计由本文取代。

## 1. 结论

1. **每个项目的公开页就是它自己的独立页面。** 像 SaaS 的发布页：一份单页 HTML（或带资源的 ZIP），自带样式与脚本，地址是 `/p/<slug>/`。站内不再为项目另排一套详情版式。
2. **`/projects` 只做索引。** 用现有的纸张刊物版式列出项目的月相、标语和最近进展，点进去就是那张独立页面。
3. **笔记（博客）不动。** 长文、合集、`/notes` 时间线、文章详情、RSS 保持现状；项目的过程记录就是 `/notes` 里按项目筛选的结果。
4. **项目模型大幅瘦身。** README、MDX、封面、摘要、技术栈、进度百分比全部移除——这些内容要么属于独立页面本身，要么从未展示。
5. **后台项目工作台重写为三个独立路由**（档案／页面／过程），取代现在约 650 行、14 个 `useState` 的单组件。

这个方向之所以成立，是因为机制已经存在：后台早就能上传 HTML／ZIP、分版本预览并上线，后端也在 `/api/p/:slug/*` 托管它。只是它一直被当作附属的「部署版本」，公开站甚至没有任何入口指向它。本方案把它扶正为项目的主体，同时删掉与它职能重叠的部分。

## 2. 范围

| | 内容 |
|---|---|
| 保留 | 公开站长文、合集、笔记时间线、文章详情、RSS；后台文章编辑器；存储、媒体库、设置、认证；月相四阶段与下弦退出规则；产物的上传、解压、版本与安全校验 |
| 改造 | 项目模型与接口、项目公开地址、札记合并（D1）、后台项目工作台、后台壳层与导航 |
| 顺延 | 合集管理页与标签（D2）、文章编辑页独立路由与自动保存、评论历史、媒体删除——与 11-08 计划阶段 2、4 一致 |
| 不做 | 在线编辑 HTML、页面模板或可视化搭建；用户／插件／主题真实功能；PostgreSQL 远期表与占位模块的清理（见 3.5） |

## 3. 现状诊断

以下均已在代码中核对。

### 3.1 项目有两套「介绍」，访客只看得到次要的那套

- 公开站项目详情页（`frontend/src/app/(site)/projects/[slug]/page.tsx`）渲染月相轨迹、三栏事实、过程时间线和 MDX README。
- 后台同时能上传独立页面并上线，但公开站**没有任何链接指向它**，公开接口也不返回是否已部署。这项功能对访客不可见。
- 结果是：真正想要的独立页面做了却到不了，站内详情页又要求维护另一份 README。

### 3.2 项目模型：存了不展示，展示的又重复

| 字段 | 现状 |
|---|---|
| `content_md`、`content_html`、`source_format` | README，四种格式；MDX 在访客请求时才编译，一个语法错误就让公开页报错，保存时无校验 |
| `description`、`cover_url` | 后台有输入框和预览卡，公开站从不读取 |
| `tech_stack` | 只在即将移除的详情页出现 |
| `current_work`、`progress_percent` | 与最新进展重复；百分比无输入仍在读写 |
| `public_id`、`owner_id`、`view_count`、`sort_order` | 建项目时不写入，恒为空或 0 |
| `status` CHECK 含 `archived` | 代码只认 `draft`／`published` |

### 3.3 项目接口：语义含混，错误被吞

- **保存即可能撤回发布。** `Update` 在 `status` 为空时回落为 `draft` 并清空 `published_at`（`repository.go:231-234`、`:248-250`）。漏传一个字段，项目就悄悄下线。
- **发布要重传整份表单。** `POST /projects/publish` 只是强制 `status=published` 的 update，后台因此把整份表单手写了两遍（`projectWorkspace.tsx:203-219` 与 `:262-276`）。没有撤回接口。
- **草稿项目的页面可被公开访问。** `/api/p/:slug/*` 只检查项目未删除（`artifact.go:219-232`）。
- **上传把所有错误报成 400 并原样回显**，包括磁盘和数据库错误及内部路径（`handler.go:263-267`）；且没有请求体上限，50 MB 的检查发生在整个请求接收完之后。
- **公开详情把所有错误报成 404**，数据库故障也一样（`handler.go:62-69`）。
- **产物只能增不能减。** 不能删除版本，不能下线；`entry_path` 恒为 `index.html`；`storage_path` 把路径写进数据库，根目录硬编码在 handler 里。
- 带参 GET（`detail?id=`、`related?id=`、`artifacts?project_id=`）违反接口细则；`POST /projects/preview` 后台没有任何调用。
- `Validate` 在 handler 与 repository 各执行一次；每个方法开头都有 `if r == nil || r.db == nil`。
- 删除项目不处理关联，之后编辑关联的文章、札记会保存失败。
- 项目模块没有 HTTP 层测试：现有 6 个测试都在 repository 和解压层。

### 3.4 后台

**项目工作台**

- 列表与编辑器靠组件状态切换，不是路由：不能直链，刷新和后退回到列表，未保存内容丢失且无提示。
- 档案、README、部署版本共用一份表单，「保存」「发布」在哪个分区都作用于全部内容。
- 同一个列表请求写了两遍（`projectWorkspace.tsx:127-154`）。TanStack Query 已安装并挂载，全后台却没有一处 `useQuery`。
- slug 只能随机重新生成，不能手写。
- 进展表单每次保存要把 8 个早已不展示的旧字段原样带回，新建时还要伪造一个 slug（`projectProcessPanel.tsx:67-69`）。
- 「打开线上站点」用的是后台域名下的地址，不是访客看到的地址。

**札记与进展**　同一类东西有四个名字（观测台、札记、进展、builds），分两张表、两个页面维护。详见 11-08 计划。

**壳层**　工作区有 23 个文件未提交（删约 3,400 行、增约 500 行，另删 `lab-home.css`），对应 11-08 计划阶段 1 的样式清理与基础组件。尚未完成：

- 导航 11 项平铺，原型页未标注；`lg` 以下侧栏隐藏且无抽屉；「帮助」指向不存在的 `/docs`。
- 侧栏「新建」与仪表盘「开始写作」都只跳到文章列表；仪表盘只统计文章，加载失败时把统计显示为 0。
- `admin.css` 仍约 2,900 行。

### 3.5 仓库层面（记录，本轮不处理）

`database/postgres/schema.sql` 有 76 张表，实际使用 12 张；`internal/modules` 下有 8 个只含 `.gitkeep` 的占位目录。涉及生产库结构核对，与本次改造无关，另立一项。

## 4. 目标设计

### 4.1 概念

```
项目 Project
├─ 档案   名称、slug、标语、月相、目标、边界、退出原因、仓库链接、站外链接
├─ 页面   独立 HTML 页面的若干不可变版本，至多一个在线
└─ 过程   挂在该项目上的札记（进展 / 札记）与长文
```

- **两个开关，各管一件事。** 「公开／草稿」决定项目是否出现在 `/projects`；「上线某版本」决定 `/p/<slug>/` 显示哪一版。项目公开且有在线版本时，页面才可访问。
- **允许没有页面的公开项目。** 新月阶段的项目可能只有想法和几条进展。此时索引卡片照常展示，只是标题不带链接。
- **「现在」与「下一步」不再存储**，取该项目最新一条公开进展的标题与 `next_step`；没有进展就不显示，不用占位文字。
- 界面与代码里只保留「长文／札记／进展／项目／页面」五个词。

### 4.2 公开地址

| 地址 | 行为 |
|---|---|
| `/projects` | 项目索引（纸张刊物版式，保留现有月相分组与 Waning 区） |
| `/p/<slug>/` | 项目独立页面，原样输出上传的 HTML 及其相对资源 |
| `/projects/<slug>` | 旧地址：有在线页面则跳转到 `/p/<slug>/`，否则跳转到 `/projects#<slug>` |
| `/notes?project=<slug>` | 该项目的过程（进展、札记、长文），复用笔记时间线 |

- 独立页面**不注入任何站点外壳**——没有站点导航、页脚或返回链接。页面是否链接回站点由页面自己决定，这正是「独立」的含义。
- 地址以 `/` 结尾是必需的：ZIP 页面里的 `./style.css` 这类相对路径依赖它。公开站需开启 `skipTrailingSlashRedirect` 并把 `/p/:slug/:path*` 转发到后端；无尾斜杠的 `/p/<slug>` 由后端重定向补齐。
- 页面与公开站同源运行脚本。公开站不含登录态与管理接口（后台在独立域名），上传者只有管理员本人，因此可接受；现有 CSP、`nosniff`、扩展名白名单与解压上限全部保留。

### 4.3 数据

**`projects`（目标形态）**

```
id, name, slug, tagline,
phase, goal, boundary, closure_kind, closure_reason,
repo_url, demo_url,
status, published_at, created_at, updated_at, deleted_at
```

- `demo_url` 保留，含义收窄为「站外链接」（例如已独立部署的产品地址），与本站托管的页面并存。
- `status IN ('draft','published')`。
- 排序：月相顺序，其次最近活动时间（最新进展日期，否则 `updated_at`）。

**`project_artifacts`**　删除 `entry_path`、`storage_path`；文件位置由「配置的页面根目录 + `public_id`」推导，根目录写入 `conf.ini`。表名不改，界面上称「页面版本」。

**`notes`**　按 D1 方案 A 执行。`tags`、`note_tags` 随本次一并建立，札记直接写入，避免标签迁移两次；标签管理页与文章标签留在后续阶段。

**迁移分两份脚本**（SQLite／PostgreSQL 各一套，同步修改两份 `schema.sql` 与就绪探针的核心表清单）：

1. `<日期>-project-pages.sql`：建新表、搬数据、给 `projects` 收紧约束。
2. `<日期>-drop-legacy.sql`：删除 `observatory_notes`、`builds` 两张旧表，以及 `projects` 上所有被移除的列。**线上核对无误、且旧 README 中需要的内容已搬进独立页面之后再手动执行。**

第一份脚本不删任何数据；代码从这一版起不再读取旧列。

### 4.4 接口

写操作一律 POST，资源用路径参数。

| 方法与路径 | 说明 |
|---|---|
| `GET /api/admin/projects` | 全量列表，不分页 |
| `POST /api/admin/projects` | 新建：名称、slug、月相 |
| `GET /api/admin/projects/:id` | 详情 |
| `POST /api/admin/projects/:id` | 更新档案，**不含 `status`** |
| `POST /api/admin/projects/:id/publish` | 公开；无请求体，服务端校验月相等条件 |
| `POST /api/admin/projects/:id/unpublish` | 撤回；保留 `published_at` |
| `POST /api/admin/projects/:id/delete` | 软删除并处理关联 |
| `GET /api/admin/projects/:id/artifacts` | 页面版本列表 |
| `POST /api/admin/projects/:id/artifacts` | 上传 HTML／ZIP（带请求体上限） |
| `POST /api/admin/projects/:id/artifacts/:artifactId/publish` | 上线该版本 |
| `POST /api/admin/projects/:id/artifacts/unpublish` | 下线当前版本 |
| `POST /api/admin/projects/:id/artifacts/:artifactId/delete` | 删除非在线版本及其文件 |
| `GET /api/projects` | 公开列表；每项附 `latest_progress` 与 `has_page` |
| `GET /api/projects/:slug` | 公开详情（供旧地址跳转判断） |
| `GET /api/p/:slug/*path` | 项目页面；增加「项目已公开」条件 |
| `GET /api/project-artifacts/:publicID/*path` | 后台隔离预览；不变 |

- **移除**：`/projects/detail`、`/projects/related`、`/projects/update`、`/projects/preview`、`/projects/artifacts/*` 旧路径；整个 `/builds` 与 `/observatory`（由 `/notes` 取代，过程查询即 `/notes` 按 `project_id` 筛选）。
- **状态只由 `publish`／`unpublish` 改变。** 更新接口不接受 `status`，从结构上消除「漏传即下线」，而不是再叠一层校验。
- **错误映射**：业务校验错误用可识别的错误类型返回 400／409；其余一律走统一 500，不回显内部信息；只有 `sql.ErrNoRows` 映射为 404。
- **列表不分页**：索引按月相分组，分页会把同一组拆开；项目是十位数量级。现有的「`page_size > 50` 静默回落为 10」随之删除。
- 预览接口不鉴权是有意取舍：iframe 无法携带 Bearer Token，UUID 不可枚举且带 `noindex`。

### 4.5 后台

**导航**（D4，窄屏为抽屉）

```
仪表盘
内容   文章 · 札记 · 合集 · 标签
项目
媒体   媒体库 · 评论
系统   存储 · 设置 · 用户〔原型〕· 插件〔原型〕· 主题〔原型〕
```

合集、标签两项在对应页面完成前不出现在导航里，不放空链接。

**项目路由**

| 路由 | 内容 |
|---|---|
| `/admin/projects` | 按月相分组的列表：名称、状态、是否有在线页面、最新进展标题与日期 |
| `/admin/projects/new` | 名称、slug、月相；创建后进入档案 |
| `/admin/projects/[id]` | 档案 |
| `/admin/projects/[id]/site` | 页面 |
| `/admin/projects/[id]/process` | 过程 |

`[id]/layout.tsx` 承载共用部分：项目名、月相、状态、三个页签、公开地址链接，以及唯一的「公开／撤回」按钮。三个子页面各自取数、各自保存。

**档案**　名称、标语、slug、月相与退出原因、目标、边界、仓库链接、站外链接。slug 可手写；已公开项目改 slug 时保存前提示旧地址将失效。没有预览卡。

**页面**　这是项目工作台的核心。左侧上传区与版本列表（版本号、说明、大小、日期、是否在线），右侧隔离预览。每个版本可预览、上线、删除；在线版本可下线。上传成功后自动选中新版本预览，但**不自动上线**——上线是单独的一步。「打开页面」链接指向公开站域名下的 `/p/<slug>/`。本页没有「保存」按钮，因为没有表单。

**过程**　顶部一行快速记录进展（标题、日期、正文、下一步、公开／草稿）；下方一条时间线混排进展、札记、关联长文，标明类型与状态，点击进入各自的编辑页。

**札记**　`/admin/notes` 列表（类型、项目、状态筛选）加独立编辑页 `/admin/notes/new`、`/admin/notes/[id]`。字段为类型、标题、正文、项目、标签、日期、状态；进展另有「下一步」。

**仪表盘**　统计改为文章、札记、项目三项，各用接口返回的总数；加载失败显示错误而不是 0。「新建」提供文章、札记、项目三个真实的新建入口。

**共用约定**

- 取数与变更使用 TanStack Query，替换手写的「`useEffect` + `active` 标志 + 重复的请求回调」。
- 有表单的页面在存在未保存修改时拦截离开。
- 使用阶段 1 已补的 `Field / Select / Tabs / ConfirmDialog / EmptyState`，不各页自写。
- 一页一职责，单文件约 250 行以内；不为凑行数拆碎片 helper。

### 4.6 公开站

- **索引卡片**：月相、名称、标语、目标、边界、最新进展（标题、日期、下一步）、最近三条过程、仓库与站外链接。项目有在线页面时，名称与「查看项目 →」指向 `/p/<slug>/`；「全部过程 →」指向 `/notes?project=<slug>`。
- **`/notes`**：新增 `project` 筛选参数，与现有的类型、合集、搜索并列；其余展示与交互不变。时间线标签收敛为「长文／札记／进展」，旧札记的「问题／观察／结论」已在迁移时拼入正文。
- **删除**：项目详情页的版式与样式、MDX 渲染及 `next-mdx-remote` 依赖。
- `loadJournal()` 少请求一个接口（札记与进展合并），其余不变。

## 5. 已定决策

| # | 问题 | 决定 | 理由 |
|---|---|---|---|
| 1 | 项目公开页的形态 | 独立 HTML 页面，地址 `/p/<slug>/`，不注入站点外壳 | 你的要求；机制已存在 |
| 2 | 站内项目详情页 | 删除，旧地址跳转 | 与独立页面职能重叠 |
| 3 | README 与 MDX | 移除 | 项目介绍由独立页面承担，不维护两份 |
| 4 | 封面、摘要、技术栈 | 移除 | 公开站不展示，或只在被删除的详情页展示 |
| 5 | 目标、边界 | 保留 | 是索引卡片的主体内容，也是「项目是一条线索」的定义 |
| 6 | 没有页面的项目能否公开 | 能 | 早期项目只有进展；强制要求页面会逼人上传占位页 |
| 7 | 上传后是否自动上线 | 否 | 先预览再上线，上线是明确的一步 |
| 8 | 是否做在线编辑或模板 | 否 | 页面在本地写好再上传；做编辑器是另一个产品 |
| 9 | 删除项目时的关联 | 进展随项目软删除；札记、长文解除关联并保留；页面文件保留在磁盘、不再可访问 | 进展脱离项目无意义；札记和长文是独立内容；软删除应可恢复 |
| 10 | 无归属项目的旧进展 | 迁移为普通札记，保持原发布状态 | 不丢数据，也不再需要「未归属」特殊区块 |
| 11 | 旧 README 数据 | 第一份迁移不删，待内容搬完后由第二份脚本清理 | 避免不可逆的内容丢失 |
| 12 | 项目列表分页 | 不分页 | 与月相分组冲突，数据量小 |
| 13 | PostgreSQL 远期表与占位模块 | 本轮不动 | 与本次改造无关，单独立项 |

## 6. 修改清单

### 数据库

| 文件 | 动作 |
|---|---|
| `database/sqlite/schema.sql`、`database/postgres/schema.sql` | `projects`、`project_artifacts` 改为目标形态；新增 `notes`、`tags`、`note_tags`；移除 `observatory_notes`、`builds` |
| `database/{sqlite,postgres}/<日期>-project-pages.sql` | 新增：建表、搬数据、收紧约束 |
| `database/{sqlite,postgres}/<日期>-drop-legacy.sql` | 新增：删除旧表与旧列，延后手动执行 |

### 后端

| 文件 | 动作 |
|---|---|
| `internal/modules/notes/` | 新增模块：model、repository、handler 及测试 |
| `internal/modules/builds/`、`internal/modules/observatory/` | 删除 |
| `internal/modules/projects/model.go` | 字段瘦身；输入拆为「新建」与「更新档案」两种，均不含 `status`；校验只保留一处 |
| `internal/modules/projects/repository.go` | 按新字段重写查询；新增 `Publish`／`Unpublish`；删除时在事务内处理关联；列表附带最新进展与是否有在线页面；去掉 nil 自检与分页 |
| `internal/modules/projects/handler.go` | 按 4.4 重排路由；修正 404／400／500 映射；删除 README 渲染与 `preview` |
| `internal/modules/projects/artifact.go` | 路径由根目录与 `public_id` 推导；新增删除与下线；页面访问增加「项目已公开」条件；上传错误分类 |
| `internal/modules/projects/handler_test.go` | 新增：状态码、更新不改变状态、草稿项目页面 404、内部错误不回显、上传超限 |
| `internal/platform/config/config.go`、`default_files/conf.ini` | 新增页面根目录配置 |
| `internal/platform/http/handler/health.go` | 更新核心表清单 |
| `cmd/server/app.go` | 挂载 `notes`，移除 `builds`、`observatory` |

### 公开站 `frontend/`

| 文件 | 动作 |
|---|---|
| `next.config.ts` | 新增 `/p/:slug/:path*` 转发；开启 `skipTrailingSlashRedirect` |
| `src/app/(site)/projects/[slug]/page.tsx` | 改为跳转：有页面去 `/p/<slug>/`，否则去 `/projects#<slug>` |
| `src/components/home/labProjects.tsx` | 卡片按 4.6 调整链接与字段 |
| `src/components/notes/notesExperience.tsx` | 新增 `project` 筛选；标签收敛为三种 |
| `src/lib/journal.ts` | 数据源改为 `notes`；条目类型改为 `article / note / progress` |
| `src/lib/api/notes.ts` | 新增，取代 `builds.ts`、`observatory.ts`（两者删除） |
| `src/lib/api/projects.ts` | 类型瘦身；新增 `latest_progress`、`has_page` |
| `src/app/lab-home.css` | 删除项目详情与 README 相关样式 |
| `package.json` | 移除 `next-mdx-remote` |

### 管理后台 `admin/`

| 文件 | 动作 |
|---|---|
| `src/components/admin/adminShell.tsx` | 导航分组、原型标注、窄屏抽屉、移除「帮助」、真实的新建入口 |
| `src/components/admin/dashboardOverview.tsx` | 三项统计、错误态、入口与导航一致 |
| `src/app/admin/projects/page.tsx` | 项目列表 |
| `src/app/admin/projects/new/page.tsx` | 新增 |
| `src/app/admin/projects/[id]/layout.tsx`、`page.tsx`、`site/page.tsx`、`process/page.tsx` | 新增 |
| `src/app/admin/notes/page.tsx`、`new/page.tsx`、`[id]/page.tsx` | 新增 |
| `src/lib/api/projects.ts` | 按 4.4 重写 |
| `src/lib/api/notes.ts` | 新增，取代 `builds.ts`、`observatory.ts`（两者删除） |
| `src/components/admin/projectWorkspace.tsx`、`projectProcessPanel.tsx`、`unassignedProgress.tsx`、`observatoryPanel.tsx` | 删除 |
| `src/app/admin/builds/`、`src/app/admin/observatory/` | 删除 |
| `src/components/admin/projectAssociationField.tsx` | 保留，改用新的项目列表接口 |
| `src/app/admin/admin.css` | 删除旧工作台中 README、预览卡、未归属进展相关样式 |

### 测试与文档

| 文件 | 动作 |
|---|---|
| `backend/test/e2e/admin-editorial.spec.cjs`、`editorial.spec.cjs`、`prepare_editorial.py` | 按新路由与新数据更新；新增「上传页面 → 上线 → `/p/<slug>/` 可访问 → 撤回后 404」 |
| `README.md`、`docs/DATABASE_SCHEMA.md`、`docs/PROJECT_STRUCTURE.md`、`docs/develop-guides/design.md` | 同步模型、路由与模块清单 |
| `docs/develop-guides/changelog.md` | 每步记录 |
| `docs/vibe/2026-11-12-ai-project-context.md` | 更正「公开站项目详情含在线构建产物入口」——当前代码中并不存在 |

## 7. 实施顺序

每一步结束都执行：相关 Go 测试 → `pnpm lint && pnpm typecheck` → Docker 实测 → 更新 `changelog.md`，单独提交。

| 步骤 | 内容 | 验证 |
|---|---|---|
| 0 | 收尾并提交在途的阶段 1：导航分组、窄屏抽屉、移除失效链接、仪表盘 | 375px 宽度可到达所有页面；深浅主题逐页截图 |
| 1 | 数据层：新表、两份 schema、第一份迁移脚本、`notes` 模块 | 模块测试；在旧数据副本上跑迁移并核对条数 |
| 2 | 项目后端：路由、发布／撤回、错误映射、上传上限、页面可见性、删除关联 | 新增的 handler 测试全部通过 |
| 3 | 后台：项目三个页面、札记页，删除旧组件 | Docker 中走通：新建 → 上传页面 → 预览 → 上线 → 公开 → 记进展 → 撤回 |
| 4 | 公开站：`/p/` 转发、索引卡片、旧地址跳转、`/notes` 项目筛选 | 带相对资源的 ZIP 页面在 `/p/<slug>/` 下样式与脚本正常加载；e2e 通过；`/notes` 前后截图一致 |
| 5 | 合集与标签（11-08 计划阶段 2） | 同原计划 |
| 6 | 其余补全（11-08 计划阶段 4） | 同原计划 |
| 7 | 线上核对后执行 `drop-legacy` 脚本 | `/healthz/ready` 正常；旧表旧列不再存在 |

步骤 1–4 是一个整体，中间状态不可上线；步骤 0、5、6 可各自独立发布。

步骤 4 中有一处需要实测确认：Next.js 默认会去掉尾斜杠，`skipTrailingSlashRedirect` 加转发规则能否让 `/p/<slug>/` 原样到达后端。若不能，退路是把项目页面交给反向代理直接转发到后端，不经过 Next.js。

## 8. Checklist

- [x] 步骤 0　导航分组、窄屏抽屉、仪表盘（与步骤 3 一起落地，尚未单独提交）
- [x] 步骤 1　数据层与迁移脚本（`drop-legacy` 只写好，不执行）
- [x] 步骤 2　项目后端
- [x] 步骤 3　后台项目工作台与札记页
- [x] 步骤 4　公开站适配（`/p/<slug>/` 的尾斜杠转发尚未在运行中的站点上实测）
- [ ] 步骤 5　合集与标签
- [ ] 步骤 6　其余补全
- [ ] 步骤 7　清理旧表旧列
- [x] 文档同步
