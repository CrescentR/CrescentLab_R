-- 确认札记迁移无误、旧 README 中需要保留的内容已放进独立页面之后，再手动执行。
-- 删除 observatory_notes、builds，并去掉 projects 上不再读取的列。

CREATE TABLE projects_next (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  tagline TEXT,
  phase TEXT NOT NULL DEFAULT '' CHECK (phase IN ('', 'research', 'building', 'live', 'waning')),
  goal TEXT NOT NULL DEFAULT '',
  boundary TEXT NOT NULL DEFAULT '',
  closure_kind TEXT NOT NULL DEFAULT '' CHECK (closure_kind IN ('', 'archived', 'abandoned')),
  closure_reason TEXT NOT NULL DEFAULT '',
  repo_url TEXT,
  demo_url TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  published_at DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at DATETIME,
  CHECK (status IN ('draft', 'published'))
);

INSERT INTO projects_next (id, name, slug, tagline, phase, goal, boundary, closure_kind, closure_reason, repo_url, demo_url, status, published_at, created_at, updated_at, deleted_at)
SELECT id, name, slug, tagline, phase, goal, boundary, closure_kind, closure_reason, repo_url, demo_url,
  CASE WHEN status = 'published' THEN 'published' ELSE 'draft' END,
  published_at, created_at, updated_at, deleted_at
FROM projects;

DROP TABLE projects;
ALTER TABLE projects_next RENAME TO projects;

DROP TABLE IF EXISTS observatory_notes;
DROP TABLE IF EXISTS builds;
