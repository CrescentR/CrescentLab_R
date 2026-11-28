# docs/vibe 索引

开发过程中的需求与验收记录，仅开发者可见。文件按日期命名，保留原位置以免 changelog 中的链接失效；本索引标明哪些仍反映当前实现，哪些已被后续改动取代、只作历史参考。新增记录时在对应分组补一行。

## 当前有效

| 主题 | 记录 |
|---|---|
| 全站页面优化、补全与设计总方案（基于当前工作区盘点；覆盖公开站、后台、接口数据、实施顺序与验收，未实施项按优先级规划） | [2026-11-15-pages-master-plan](2026-11-15-pages-master-plan.md) |
| 项目独立页面与后台改造方案（已定稿；项目公开页改为独立 HTML 页面，取代后台改造计划中的项目详情设计） | [2026-11-12-project-and-admin-redesign](2026-11-12-project-and-admin-redesign.md) |
| AI 项目上下文速览 | [2026-11-12-ai-project-context](2026-11-12-ai-project-context.md) |
| GitHub Actions 自动发布 | [2026-11-08-github-actions-deployment](2026-11-08-github-actions-deployment.md) |
| 后台改造计划（合集与标签、纸张风样式、项目与札记重构） | [2026-11-08-admin-overhaul-plan](2026-11-08-admin-overhaul-plan.md) |
| 公开站视觉（纸张刊物） | [2026-10-21-paper-journal-redesign](2026-10-21-paper-journal-redesign.md)、[2026-10-21-public-site-reference](2026-10-21-public-site-reference.md)、[2026-10-20-homepage-reference](2026-10-20-homepage-reference.md) |
| 项目为长期线索、进展归入项目 | [2026-10-29-projects-as-threads](2026-10-29-projects-as-threads.md) |
| 项目详情、MDX 与内容集合 | [2026-09-03-projects-collections-mdx](2026-09-03-projects-collections-mdx.md) |
| 前台／后台拆分为两个工程 | [2026-09-01-frontend-admin-split](2026-09-01-frontend-admin-split.md) |
| 存储策略、上传与媒体库 | [2026-08-01-storage-policies-and-content-uploads](2026-08-01-storage-policies-and-content-uploads.md)、[2026-08-01-image-upload-and-storage-strategy](2026-08-01-image-upload-and-storage-strategy.md)、[2026-08-22-media-library-upload](2026-08-22-media-library-upload.md) |
| 后台编辑器 | [2026-08-01-tiptap-color-and-codeblock](2026-08-01-tiptap-color-and-codeblock.md)、[2026-08-09-project-cms-editor-redesign](2026-08-09-project-cms-editor-redesign.md)、[2026-07-23-admin-typography](2026-07-23-admin-typography.md) |
| 设置模块本地联调 | [2026-07-06-settings-local-smoke](2026-07-06-settings-local-smoke.md) |

## 部分过时

| 记录 | 说明 |
|---|---|
| [2026-08-23-observatory-builds-cloud-media](2026-08-23-observatory-builds-cloud-media.md) | 观测台与云端媒体仍有效；独立的「构建中」入口已由 2026-10-29 并入项目 |
| [2026-08-01-auth-registration-and-comments](2026-08-01-auth-registration-and-comments.md) | 登录与评论审核仍有效；公开注册与评论提交已于 2026-09-01 关闭，相关代码已删除 |

## 规划与执行记录

[2026-07-07-backend-roadmap](2026-07-07-backend-roadmap.md)、[2026-07-18-project-audit-planning](2026-07-18-project-audit-planning.md)、[2026-07-18-phase-01-execution](2026-07-18-phase-01-execution.md)、[2026-07-21-phase-02-backend](2026-07-21-phase-02-backend.md)、[2026-07-29-content-platform-prd.zh-CN](2026-07-29-content-platform-prd.zh-CN.md)、[2026-07-29-content-platform-design-prd.zh-CN](2026-07-29-content-platform-design-prd.zh-CN.md)、[2026-07-29-homepage-content-prd](2026-07-29-homepage-content-prd.md)、[2026-07-30-editor-and-project-release-studio](2026-07-30-editor-and-project-release-studio.md)、[2026-07-31-admin-edit-and-prototypes](2026-07-31-admin-edit-and-prototypes.md)

## 历史：已被后续视觉改版取代

以下公开站视觉、动效和页面方案均已被 2026-09-01 数字刊物改版及 2026-10-21 纸张刊物改版取代，相关组件大多已删除。

- 首页：[2026-07-07-frontend-homepage-redesign](2026-07-07-frontend-homepage-redesign.md)、[2026-07-09-homepage-editorial-reference](2026-07-09-homepage-editorial-reference.md)、[2026-07-11-crescent-lab-home-redesign](2026-07-11-crescent-lab-home-redesign.md)、[2026-07-11-homepage-hero-motion](2026-07-11-homepage-hero-motion.md)、[2026-07-13-webgl-gravity-core](2026-07-13-webgl-gravity-core.md)
- 动效与导航：[2026-07-19-gsap-experiment-observatory](2026-07-19-gsap-experiment-observatory.md)、[2026-07-20-frontend-motion-components](2026-07-20-frontend-motion-components.md)、[2026-07-21-frontend-ui-motion-system](2026-07-21-frontend-ui-motion-system.md)、[2026-07-23-hashless-navigation-3d-observatory](2026-07-23-hashless-navigation-3d-observatory.md)
- 配色与公开站 UI：[2026-07-30-frontend-tabs-and-palette](2026-07-30-frontend-tabs-and-palette.md)、[2026-07-30-light-theme-ui-polish.zh-CN](2026-07-30-light-theme-ui-polish.zh-CN.md)、[2026-08-25-public-site-ui](2026-08-25-public-site-ui.md)、[2026-08-25-wenkai-inline-text](2026-08-25-wenkai-inline-text.md)、[2026-09-01-public-zine-redesign](2026-09-01-public-zine-redesign.md)
- 笔记与文章详情：[2026-07-31-notes-list-redesign](2026-07-31-notes-list-redesign.md)、[2026-07-31-immersive-article-detail-redesign](2026-07-31-immersive-article-detail-redesign.md)、[2026-08-24-note-detail-redesign](2026-08-24-note-detail-redesign.md)、[2026-08-28-personal-note-detail-redesign](2026-08-28-personal-note-detail-redesign.md)、[2026-08-31-article-detail-editorial-redesign](2026-08-31-article-detail-editorial-redesign.md)、[2026-08-31-article-detail-magazine-redesign](2026-08-31-article-detail-magazine-redesign.md)
