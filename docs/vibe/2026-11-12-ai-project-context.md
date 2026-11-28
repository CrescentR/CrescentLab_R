# CrescentLab_R — AI 上下文速览文档（Project Context Brief）

> **2026-11-12 更正**：下文仍保留改造前的模块表和「公开站项目详情含在线构建产物入口」的描述。那条入口当时并不存在。现以 [2026-11-12-project-and-admin-redesign.md](2026-11-12-project-and-admin-redesign.md) 为准：项目公开页是 `/p/<slug>/` 上的独立 HTML，札记与进展合并为 `notes`，`builds` 与 `observatory` 已删除。

> **用途说明**：本文档供 AI 架构师 / 编码助手快速建立对 `CrescentLab_R` 项目的完整、准确认知。所有内容基于当前代码库真实状态整理（纠正了仓库部分早期文档的滞后描述），包含**不可违背的工程铁律**、**架构与模块现状**、**数据库与接口清单**以及**已拍板待执行的演进计划**。

---

## 1. 项目定位与核心理念

- **定位**：自托管的个人数字刊物 / 博客 / 长期项目研发实验室 CMS（单管理员模式，已关闭公开注册与匿名评论提交）。
- **核心理念**：「记录进展 · 整理方法 · 分享成果」。
  - **长文（Articles）**：深度文章，归属于「合集（Collections / `post_categories`）」，支持关联项目、修订历史记录（`revisions_json`）、重点高亮标题与目录。
  - **项目（Projects）**：不是静态作品集卡片，而是**一条长期线索（Thread）**。用四段「月相」表达所处阶段（新月 `research` 研究中 → 上弦 `building` 构建中 → 满月 `live` 已上线 → 下弦 `waning` 收尾/归档 `archived`/放弃 `abandoned`），包含目标（`goal`）、边界（`boundary`）、现在（`current_work`）、关联的进展/札记/长文时间线，以及可在线托管访问的静态构建产物（`project_artifacts`，支持 HTML / ZIP 上传与版本发布）。
  - **札记与进展（Observatory Notes & Builds）**：记录日常实验观察、失败复盘与项目阶段性进展。
- **视觉设计语言（纸张刊物风 / Paper Journal）**：
  - 公开站采用纸张刊物排版：暖纸底色 `#f4f1ea` / 墨色 `#1a1a18`（深色模式 `#0f100e` / `#f1eee4`），荧光绿 `#d9ff43` 划重点，钴蓝 `#3442e0` 链接，橙色 `#ff5b35` 标注放弃与修订提醒。
  - 字体体系：中文标题 `Noto Serif SC`（宋体），英文标题 `Instrument Serif`（斜体），日期/编号/分类 `JetBrains Mono`（等宽）。

---

## 2. 整体技术栈与三端拓扑

仓库采用 **单仓库三服务（Monorepo, 3 Deployable Services）** 架构，前后台完全拆分为两个独立的 Next.js 工程：

```mermaid
flowchart LR
  subgraph Client["浏览器端"]
    PubUser["访客"]
    AdminUser["管理员"]
  end

  subgraph Services["Docker Compose / 生产环境"]
    FE["frontend (Next.js 16)\nPort: 3000\nme.crescentr.cn"]
    AD["admin (Next.js 16)\nPort: 3001\nisme.crescentr.cn"]
    BE["backend (Go 1.26 + Gin)\nPort: 8091 (仅内网)"]
    DB[("SQLite (开发/测试)\nPostgreSQL (生产)")]
  end

  PubUser --> FE
  AdminUser --> AD
  FE -- "/api/*, /f/*, /p/*" --> BE
  AD -- "/api/*, /api/admin/*" --> BE
  BE --> DB
```

| 层级 | 技术选型 | 关键说明 |
|---|---|---|
| **后端 (`cmd/`, `internal/`)** | Go 1.26、Gin、原生 `database/sql` | 双数据库驱动（`modernc.org/sqlite` + `pgx/v5`），JWT (`HS256`) + `bcrypt`，`bluemonday` HTML 净化，`goldmark` Markdown 渲染 |
| **公开前台 (`frontend/`)** | Next.js 16 (App Router)、React 19、TypeScript、Tailwind CSS 4 | 仅封装公开只读 API，不含任何后台代码或认证逻辑；服务端渲染 + 纸张刊物视觉 |
| **管理后台 (`admin/`)** | Next.js 16 (App Router)、React 19、TypeScript、Tailwind CSS 4、Tiptap | 独立部署，内置 JWT Access/Refresh Token 自动刷新拦截器、Tiptap 富文本/Markdown 编辑器 |
| **状态与图标** | Zustand、TanStack Query、`lucide-react` | 样式强约束使用 CSS Variables（见各自 `src/app/globals.css`） |

---

## 3. 硬性工程约束与开发铁律（设计方案必读）

> [!IMPORTANT]
> 以下规则来自项目 `AGENTS.md` 与架构规范，任何新方案或代码改动**必须严格遵守**，违反将被直接否决。

### 3.1 HTTP 接口设计规范
1. **禁用 `PUT` 和 `DELETE`**：全项目接口除无需传参（或纯读取）使用 `GET` 外，**所有写操作（新建、更新、删除、状态变更）及复杂带参操作必须使用 `POST`**。
2. **路径参数允许使用**：强 ID / Slug 属性的资源允许使用路径参数（如 `/api/articles/:slug`、`/api/admin/storage/policies/:id`）。
3. **统一错误响应**：所有异常均返回 `{ "code": "ERROR_CODE", "message": "可读描述", "request_id": "req_xxx" }`，内部错误（500）绝不向客户端泄露底层 SQL 或堆栈信息。

### 3.2 数据库铁律
1. **无自动 Migration / 无 ORM 黑盒**：数据库表结构唯一真源是 `database/sqlite/schema.sql` 与 `database/postgres/schema.sql`。新增表或字段**必须同时修改这两个文件**，并提供同日期的手动升级脚本 `database/{sqlite,postgres}/YYYY-MM-DD-*.sql`。Go 进程启动时绝不自动建表或改表。
2. **四禁原则**：
   - **禁止物理外键**（跨表关系仅存 `*_id` 逻辑字段，由 Go 应用层校验，如 `internal/shared/projectref/validate.go`）。
   - **禁止触发器**（`updated_at` 等由应用层维护）。
   - **禁止视图与数据库函数**。
   - **禁止 SQL 内置 Bootstrap 数据**（管理员通过 `crescentlab admin init` CLI 初始化）。
3. **SQL 方言兼容**：Repository 层手写 SQL，通过占位符适配 SQLite（`?`）与 PostgreSQL（`$1, $2`）。
4. **就绪探针强校验**：`GET /healthz/ready` 会检查核心表是否存在，缺表直接返回 503。

### 3.3 代码风格与架构品味
1. **Simplicity First（极简优先）**：只写满足验收标准的最小代码，不写投机性抽象、通用框架或未要求的配置项。
2. **严禁过度防御（Fail-Fast）**：**绝不允许用隐式 fallback / 默认回退机制掩盖设计缺陷或数据错误**。非预期状态应直接暴露错误并修复。
3. **拒绝碎片化 Helper（遵循向下规则 The Stepdown Rule）**：不要把简单线性逻辑拆成一堆细碎小函数；文件顶部放高层次公开方法，实现细节逐层向下展开。
4. **验证闭环**：Go 单元测试与被测包同目录（`*_test.go`）；前端单测/集成/Playwright E2E 位于 `backend/test/{unit,integration,e2e}`；功能完成后必须在 Docker 环境中实测，并同步更新 `docs/develop-guides/changelog.md`。

---

## 4. 目录结构与模块真实状态

### 4.1 后端模块（`internal/modules/`）

> [!WARNING]
> `docs/PROJECT_STRUCTURE.md` 和 `database/postgres/schema.sql` 中包含早期规划的远期表/目录，但**实际已实现并挂载到 `cmd/server/app.go` 的只有以下 9 个核心模块**：

| 模块目录 | 状态 | 核心职责 |
|---|---|---|
| `auth` | ✅ 已上线 | 登录、Refresh Token 刷新、登出撤销（SHA256 存入 `auth_tokens`）、获取当前用户、修改密码 |
| `users` | ✅ 已上线 | 用户模型与数据库读写（服务于管理员认证与 CLI 初始化） |
| `content` | ✅ 已上线 | 文章（`articles`）CRUD、预览、发布、修订记录生成；合集（`post_categories`）CRUD |
| `projects` | ✅ 已上线 | 项目线索（`projects`）CRUD、月相与下弦退出校验、关联内容聚合查询、静态产物（`project_artifacts`）上传/解压/托管 |
| `observatory` | ✅ 已上线 | 观测台碎片笔记（`observatory_notes`）CRUD |
| `builds` | ✅ 已上线 | 项目进展记录（`builds`）CRUD、未归属旧进展重绑项目（`assign`） |
| `storage` | ✅ 已上线 | 存储策略（`storage_policies`）管理（支持 AWS S3 / R2 / OSS / COS / 七牛 / S3 兼容 / OneDrive OAuth）、凭据 AES-GCM 加密（`data/storage/storage.key`）、文件上传（`files`）与 `/f/:id` 直链下载代理 |
| `comments` | ✅ 已上线 | 后台待审评论列表与审核状态流转（公开提交已关闭） |
| `settings` | ✅ 已上线 | 站点键值配置（`settings` 表）读取与批量保存 |
| `albums`, `analytics`, `links`, `media`, `music`, `notifications`, `plugins`, `themes` | ⚪ 仅占位 | 目录下仅有 `.gitkeep`，**无业务代码**（其中媒体上传实际合并在 `storage` 模块实现） |

### 4.2 共享层与平台层
- `internal/platform/`：`config`（INI 配置读取）、`database`（SQLite/PG 连接池与健康检查）、`http`（Gin Server、统一错误码、`request_id`、JWT `RequireAuth`/`RequireAdmin` 中间件）、`logger`（`slog`）。
- `internal/shared/`：
  - `auth`：JWT 签发校验与 bcrypt 哈希。
  - `markdown`：Goldmark Markdown 转 HTML。
  - `editorhtml`：Tiptap / 富文本 HTML 安全净化（`bluemonday`）。
  - `projectref`：跨模块校验 `project_id` 是否存在且未软删除。

### 4.3 公开前台（`frontend/src/`）
- **路由结构（`app/(site)/`）**：
  - `/` (`page.tsx`)：纸张刊物首页（最新长文与札记双栏、长文索引、合集、项目概览、关于区块）。
  - `/notes`：按月份混排长文、札记与项目进展的时间线归档页（原 `/building`、`/experiments`、`/updates` 均已重定向至 `/notes`）。
  - `/articles/[slug]`：纸张阅读布局（大标题、重点高亮、左侧目录、真实封面、修订记录、相邻文章与合集导航）。
  - `/projects` & `/projects/[slug]`：按月相展示项目列表；详情页展示月相轨迹、目标/边界/现在/下一步、关联的进展+长文+札记完整时间线、README 正文及在线构建产物入口。
  - `/rss.xml`：RSS 订阅源 Route Handler。
- **核心聚合器**：`frontend/src/lib/journal.ts` 中的 `loadJournal()` 并发拉取公开的文章、观测台札记、构建进展、项目和合集，组装为统一的 `JournalEntry` 时间线。

### 4.4 管理后台（`admin/src/`）
- **路由结构**：
  - `/login`：管理员登录页。
  - `/admin`：仪表盘概览（`dashboardOverview.tsx`）。
  - `/admin/postManagement` & `/admin/postManagement/new`：文章管理与 Tiptap 编辑器工作台（`articleWorkspace.tsx`, `articleEditorWorkspace.tsx`）。
  - `/admin/projects`：项目工作台（`projectWorkspace.tsx`），含「档案 / README / 过程（进展 CRUD + 关联内容） / 部署版本（Artifact 上传发布）」四大分区，以及未归属旧进展分配器。
  - `/admin/observatory`：观测台笔记管理面板（`observatoryPanel.tsx`）。
  - `/admin/media`：媒体库上传与浏览面板（`mediaLibraryPanel.tsx`，调用 `/api/admin/storage/*`）。
  - `/admin/storage`：云存储策略配置面板（`storagePolicyPanel.tsx`）。
  - `/admin/comments`：评论审核面板（`commentModerationPanel.tsx`）。
  - `/admin/settings`：站点与品牌设置（`siteSettingsForm.tsx`）。
  - `/admin/builds`：已废弃，直接重定向至 `/admin/projects`。
  - `/admin/users`, `/admin/plugins`, `/admin/themes`：**纯前端 `localStorage` 原型页**（基于 `adminPrototypeWorkbench.tsx`，未接后端）。

---

## 5. 当前核心数据库表（以 `database/sqlite/schema.sql` 为准）

当前实际挂载并经过就绪探针校验的核心业务表共 **12 张**：

1. **`users`**：管理员与用户账户（`id`, `username`, `username_key`, `password_hash`, `nickname`, `status`, `is_system` 等）。
2. **`auth_tokens`**：已撤销的 Refresh Token 黑名单（`user_id`, `token_hash`, `purpose`, `revoked_at`）。
3. **`settings`**：站点配置表（`scope`, `group_key`, `key`, `value`, `value_type`, `is_public`）。
4. **`storage_policies`**：存储策略（`name`, `type`, `bucket`, `endpoint`, `region`, `base_url`, `root_prefix`, 加密存储的 S3/OneDrive 凭据, `is_default`, `status`）。
5. **`files`**：已上传文件索引（`storage_policy_id`, `name`, `object_key`, `uri`, `mime_type`, `size_bytes`）。
6. **`post_categories`**：文章合集（`id`, `parent_id`, `name`, `slug`, `description`, `sort_order`, `article_count`）。
7. **`articles`**：长文表
   - 核心字段：`id`, `public_id`, `category_id`, `project_id`, `title`, `title_emphasis`（标题重点高亮词）, `slug`, `excerpt`, `content_md`, `content_html`, `source_format` (`markdown`/`tiptap`/`html`), `cover_url`, `status` (`draft`/`published`/`archived`/`scheduled`), `visibility`, `revisions_json`（修订历史 JSON 数组）, `published_at`, `deleted_at`。
8. **`projects`**：项目线索表
   - 核心字段：`id`, `public_id`, `name`, `slug`, `tagline`, `description`, `phase` (`''`/`research`/`building`/`live`/`waning`), `goal`, `boundary`, `current_work`, `progress_percent`, `closure_kind` (`''`/`archived`/`abandoned`), `closure_reason`, `content_md`, `content_html`, `source_format`, `repo_url`, `demo_url`, `tech_stack` (JSON), `status` (`draft`/`published`), `published_at`, `deleted_at`。
9. **`project_artifacts`**：项目静态部署版本产物表
   - 核心字段：`id`, `project_id`, `public_id`, `version`, `label`, `source_type` (`html`/`zip`), `entry_path`, `storage_path`, `size_bytes`, `sha256`, `is_published`, `published_at`。
10. **`observatory_notes`**：实验观测台札记表
    - 核心字段：`id`, `public_id`, `project_id`, `title`, `content_md`, `content_html`, `question`, `observation`, `conclusion`, `next_step`, `tags` (JSON), `note_type`, `status`, `visibility`, `is_featured`, `deleted_at`。
11. **`builds`**：项目进展表
    - 核心字段：`id`, `public_id`, `project_id`, `name`, `slug`, `one_liner`, `stage`, `round_goal`, `latest_progress`, `next_step`, `status` (`draft`/`published`/`archived`), `progressed_at`, `published_at`, `deleted_at`。
12. **`comments`**：文章评论表（`id`, `article_id`, `user_id`, `nickname`, `content`, `content_html`, `status` (`pending`/`approved`/`rejected`), `deleted_at`）。

---

## 6. 当前已注册 HTTP API 路由全景

### 6.1 探针、公开与静态托管接口
| 方法 & 路径 | 模块 | 说明 |
|---|---|---|
| `GET /healthz/live` | `platform/http` | 进程存活检查 |
| `GET /healthz/ready` | `platform/http` | 数据库连通性 + 核心表存在性检查 |
| `POST /api/auth/login` | `auth` | 管理员登录，签发 `access_token` (2h) + `refresh_token` (7d) |
| `POST /api/auth/refresh` | `auth` | 刷新 Access Token |
| `POST /api/auth/logout` | `auth` | 撤销 Refresh Token |
| `GET /api/auth/me` | `auth` | 获取当前登录管理员信息（需 `RequireAuth`） |
| `GET /api/articles` | `content` | 公开文章分页列表（支持 `category`、`project_id`、`q` 过滤） |
| `GET /api/articles/:slug` | `content` | 公开文章详情（含相邻文章与合集上下文） |
| `GET /api/collections` | `content` | 公开合集列表 |
| `GET /api/projects` | `projects` | 公开项目列表 |
| `GET /api/projects/:slug` | `projects` | 公开项目详情 |
| `GET /api/project-artifacts/:publicID/*path` | `projects` | 按构建版本 `public_id` 预览静态产物文件 |
| `GET /api/p/:slug/*path` | `projects` | 访问项目当前已发布的静态产物站点 |
| `GET /api/observatory` | `observatory` | 公开观测台札记列表 |
| `GET /api/builds` | `builds` | 公开项目进展列表（支持 `project_id`） |
| `GET /f/:id` | `storage` | 媒体文件代理下载 / 直链读取 |
| `GET /api/storage/onedrive/callback` | `storage` | OneDrive OAuth 回调 |

### 6.2 管理后台接口（统一前缀 `/api/admin`，受 `RequireAuth` + `RequireAdmin` 保护）
| 方法 & 路径 | 模块 | 说明 |
|---|---|---|
| `POST /api/admin/auth/change-password` | `auth` | 修改管理员密码 |
| `GET /api/admin/settings` | `settings` | 读取全部站点设置 |
| `POST /api/admin/settings` | `settings` | 批量保存站点设置 |
| `GET /api/admin/collections` | `content` | 后台合集列表 |
| `POST /api/admin/collections` | `content` | 创建合集 |
| `POST /api/admin/collections/update` | `content` | 更新合集 |
| `POST /api/admin/collections/delete` | `content` | 删除合集 |
| `GET /api/admin/articles` | `content` | 后台文章列表 |
| `GET /api/admin/articles/detail` | `content` | 后台文章详情（`?id=`） |
| `POST /api/admin/articles` | `content` | 新建文章草稿 |
| `POST /api/admin/articles/preview` | `content` | 渲染文章 Markdown/HTML 预览 |
| `POST /api/admin/articles/update` | `content` | 更新文章（已发布文章传入 `revision_note` 会记录修订历史） |
| `POST /api/admin/articles/publish` | `content` | 发布文章 |
| `POST /api/admin/articles/delete` | `content` | 软删除文章 |
| `GET /api/admin/projects` | `projects` | 后台项目列表 |
| `GET /api/admin/projects/detail` | `projects` | 后台项目详情（`?id=`） |
| `GET /api/admin/projects/related` | `projects` | 查询项目关联的长文与札记摘要（`?id=`，含草稿/私有） |
| `POST /api/admin/projects` | `projects` | 新建项目 |
| `POST /api/admin/projects/preview` | `projects` | 项目正文预览渲染 |
| `POST /api/admin/projects/update` | `projects` | 更新项目 |
| `POST /api/admin/projects/publish` | `projects` | 发布项目 |
| `POST /api/admin/projects/delete` | `projects` | 软删除项目 |
| `GET /api/admin/projects/artifacts` | `projects` | 项目静态部署版本列表（`?project_id=`） |
| `POST /api/admin/projects/artifacts/upload` | `projects` | 上传 HTML 或 ZIP 静态构建产物 |
| `POST /api/admin/projects/artifacts/publish` | `projects` | 指定某个版本为当前公开产物 |
| `GET /api/admin/observatory` | `observatory` | 后台观测台列表 |
| `GET /api/admin/observatory/detail` | `observatory` | 后台观测台详情（`?id=`） |
| `POST /api/admin/observatory` | `observatory` | 新建观测台札记 |
| `POST /api/admin/observatory/update` | `observatory` | 更新观测台札记 |
| `POST /api/admin/observatory/delete` | `observatory` | 软删除观测台札记 |
| `GET /api/admin/builds` | `builds` | 后台项目进展列表 |
| `GET /api/admin/builds/detail` | `builds` | 后台进展详情（`?id=`） |
| `POST /api/admin/builds` | `builds` | 新建项目进展 |
| `POST /api/admin/builds/update` | `builds` | 更新项目进展 |
| `POST /api/admin/builds/assign` | `builds` | 将未归属旧进展绑定到指定项目 |
| `POST /api/admin/builds/delete` | `builds` | 软删除项目进展 |
| `GET /api/admin/storage/policies` | `storage` | 存储策略列表 |
| `POST /api/admin/storage/policies` | `storage` | 新建存储策略 |
| `POST /api/admin/storage/policies/:id` | `storage` | 更新存储策略基本配置 |
| `POST /api/admin/storage/policies/:id/credentials/reset` | `storage` | 重置存储策略密钥 |
| `POST /api/admin/storage/policies/:id/status` | `storage` | 启用/禁用存储策略 |
| `POST /api/admin/storage/policies/:id/default` | `storage` | 设为默认存储策略 |
| `POST /api/admin/storage/policies/:id/test` | `storage` | 测试存储策略连通性 |
| `POST /api/admin/storage/policies/:id/onedrive/authorize` | `storage` | 生成 OneDrive OAuth 授权地址 |
| `GET /api/admin/storage/files` | `storage` | 已上传媒体文件列表 |
| `POST /api/admin/storage/upload` | `storage` | 上传媒体文件（Multipart） |
| `GET /api/admin/comments` | `comments` | 待审评论列表 |
| `POST /api/admin/comments/review` | `comments` | 批准或拒绝评论 |

---

## 7. 当前已知问题与待执行的演进计划（关键设计输入）

在 `docs/vibe/2026-11-08-admin-overhaul-plan.md` 中，项目已经完成了一轮深度审计并确定了 4 项关键决策（D1–D4），**目前处于「决策已确认，待按阶段执行」状态**。如果你正在设计新方案，请务必了解这些背景与痛点：

### 7.1 现有痛点摘要
1. **概念分裂与冗余（`observatory_notes` vs `builds`）**：
   - 目前「观测台札记」和「项目进展（builds）」分属两张表、两个模块，但前端展示时都混排在时间线里；`builds` 表还残留着早期独立模块的无用字段（`slug`, `stage`, `one_liner`, `round_goal` 等）；`projects.current_work` 与最新进展重复。
2. **合集（Collections）与标签（Tags）缺口**：
   - 合集后端有接口（存在未过滤 `deleted_at`、硬删除、直接写 SQL 等缺陷），但后台没有独立管理页，只能在文章编辑器下拉框读取。
   - 文章尚无完整的后台标签管理与多对多绑定能力。
3. **后台样式包袱与响应式缺陷**：
   - `admin/` 工程中残留了从 `frontend/` 复制过来的大量死样式（`globals.css`、`admin.css`），深色模式存在写死的浅色 `rgba`，窄屏（`< lg`）侧栏隐藏后没有抽屉导航按钮。
4. **后台交互体验与接口规范遗留**：
   - 文章/项目/札记编辑页不是独立路由（状态存在组件内，无法直链、后退即丢状态）；
   - 列表固定拉取 50 条无分页组件；文章自动保存会把已发布文章的修改直接推上线；
   - 部分后台接口（如 `GET /api/admin/*/detail?id=`）违反了「带参接口必须使用 POST 或路径参数」的编码细则。

### 7.2 已确认的 4 项改造决策（D1–D4）
- **D1（模型合并）**：新建统一的 `notes` 表与模块，彻底取代 `observatory_notes` 与 `builds`。通过 `kind`（`note` 札记 / `progress` 进展）区分，正文统一为 `body_md`，进展保留可选 `next_step`，记录日期统一为 `happened_at`。同时移除 `projects.progress_percent` 与 `projects.current_work`（「现在」直接取最新进展）。
- **D2（合集 + 标签）**：补齐后台「合集」管理页与「标签（`tags` + `article_tags` / `note_tags`）」管理页，公开站 `/notes` 支持按标签筛选。
- **D3（后台视觉统一）**：清理无用 CSS，后台色彩与排版对齐公开站的「纸张刊物风」（暖纸/墨色/钴蓝 + 宋体标题 + 等宽编号），保持工具型布局并补齐 `Select / Tabs / ConfirmDialog / Pagination / EmptyState` 基础组件与窄屏抽屉导航。
- **D4（导航重组）**：后台导航按「仪表盘 / 内容（文章·札记·合集·标签） / 项目 / 媒体（媒体库·评论） / 系统（存储·设置·原型页）」分组，并将 `users / plugins / themes` 明确标注为「原型」。
