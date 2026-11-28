-- 已有库升级到「项目独立页面 + 统一札记」。一次性执行。
-- 不删除 projects 上的旧列（README 等），那些留给 2026-11-12-drop-legacy.sql。
-- 页面文件仍在 data/project-artifacts/<public_id>/，本脚本只去掉表里的路径列。

CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  public_id TEXT UNIQUE,
  project_id INTEGER,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body_md TEXT NOT NULL DEFAULT '',
  body_html TEXT NOT NULL DEFAULT '',
  next_step TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  happened_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at DATETIME,
  CHECK (kind IN ('note', 'progress')),
  CHECK (status IN ('draft', 'published'))
);

CREATE INDEX IF NOT EXISTS idx_notes_project_happened ON notes (project_id, happened_at DESC) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS note_tags (
  note_id INTEGER NOT NULL,
  tag_id INTEGER NOT NULL,
  PRIMARY KEY (note_id, tag_id)
);

INSERT INTO notes (id, public_id, project_id, kind, title, body_md, next_step, status, happened_at, created_at, updated_at, deleted_at)
SELECT id, public_id, project_id, 'note', title,
  trim(
    CASE WHEN trim(question) <> '' THEN '## 问题' || char(10) || question || char(10) || char(10) ELSE '' END ||
    CASE WHEN trim(observation) <> '' THEN '## 观察' || char(10) || observation || char(10) || char(10) ELSE '' END ||
    CASE WHEN trim(conclusion) <> '' THEN '## 结论' || char(10) || conclusion || char(10) || char(10) ELSE '' END ||
    COALESCE(content_md, '')
  ),
  '',
  CASE WHEN visibility = 'public' THEN 'published' ELSE 'draft' END,
  created_at, created_at, updated_at, deleted_at
FROM observatory_notes
WHERE NOT EXISTS (SELECT 1 FROM notes n WHERE n.id = observatory_notes.id);

INSERT INTO notes (public_id, project_id, kind, title, body_md, next_step, status, happened_at, created_at, updated_at, deleted_at)
SELECT public_id, project_id,
  CASE WHEN project_id IS NULL THEN 'note' ELSE 'progress' END,
  name,
  CASE WHEN trim(latest_progress) <> '' THEN latest_progress ELSE one_liner END,
  CASE WHEN project_id IS NULL THEN '' ELSE next_step END,
  CASE WHEN status = 'published' THEN 'published' ELSE 'draft' END,
  COALESCE(progressed_at, created_at),
  created_at, updated_at, deleted_at
FROM builds
WHERE NOT EXISTS (
  SELECT 1 FROM notes n
  WHERE n.title = builds.name AND n.happened_at = COALESCE(builds.progressed_at, builds.created_at)
);

INSERT INTO tags (name, slug)
SELECT DISTINCT je.value, je.value
FROM observatory_notes o, json_each(o.tags) je
WHERE je.value <> '' AND NOT EXISTS (SELECT 1 FROM tags t WHERE t.name = je.value);

INSERT INTO note_tags (note_id, tag_id)
SELECT o.id, t.id
FROM observatory_notes o, json_each(o.tags) je
JOIN tags t ON t.name = je.value
WHERE NOT EXISTS (SELECT 1 FROM note_tags nt WHERE nt.note_id = o.id AND nt.tag_id = t.id);

UPDATE projects SET status = 'draft' WHERE status = 'archived';

CREATE TABLE project_artifacts_next (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  public_id TEXT NOT NULL UNIQUE,
  version INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  source_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL,
  is_published BOOLEAN NOT NULL DEFAULT false,
  published_at DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (project_id, version),
  CHECK (source_type IN ('html', 'zip'))
);

INSERT INTO project_artifacts_next (id, project_id, public_id, version, label, source_type, size_bytes, sha256, is_published, published_at, created_at)
SELECT id, project_id, public_id, version, label, source_type, size_bytes, sha256, is_published, published_at, created_at
FROM project_artifacts;

DROP TABLE project_artifacts;
ALTER TABLE project_artifacts_next RENAME TO project_artifacts;
