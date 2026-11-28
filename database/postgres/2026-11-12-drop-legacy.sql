-- 确认札记迁移无误、旧 README 中需要保留的内容已放进独立页面之后，再手动执行。
-- 删除 observatory_notes、builds，并去掉 projects 上不再读取的列。

ALTER TABLE projects DROP COLUMN IF EXISTS public_id;
ALTER TABLE projects DROP COLUMN IF EXISTS owner_id;
ALTER TABLE projects DROP COLUMN IF EXISTS description;
ALTER TABLE projects DROP COLUMN IF EXISTS content_md;
ALTER TABLE projects DROP COLUMN IF EXISTS content_html;
ALTER TABLE projects DROP COLUMN IF EXISTS source_format;
ALTER TABLE projects DROP COLUMN IF EXISTS cover_url;
ALTER TABLE projects DROP COLUMN IF EXISTS current_work;
ALTER TABLE projects DROP COLUMN IF EXISTS progress_percent;
ALTER TABLE projects DROP COLUMN IF EXISTS tech_stack;
ALTER TABLE projects DROP COLUMN IF EXISTS sort_order;
ALTER TABLE projects DROP COLUMN IF EXISTS view_count;

ALTER TABLE projects DROP CONSTRAINT IF EXISTS projects_status_check;
ALTER TABLE projects ADD CONSTRAINT projects_status_check CHECK (status IN ('draft', 'published'));

DROP INDEX IF EXISTS ux_builds_slug_active;
DROP INDEX IF EXISTS idx_builds_home;
DROP TABLE IF EXISTS observatory_notes;
DROP TABLE IF EXISTS builds;
