package notes

import (
	"context"
	"database/sql"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	_ "modernc.org/sqlite"
)

func TestPublicNotesHideDraftsAndKeepTags(t *testing.T) {
	gin.SetMode(gin.TestMode)
	repo := openNoteRepo(t)
	if _, err := repo.db.Exec("INSERT INTO projects (name, slug, phase) VALUES ('线索', 'thread', 'building')"); err != nil {
		t.Fatal(err)
	}
	projectID := int64(1)
	input := WriteInput{ProjectID: &projectID, Kind: "note", Title: "公开札记", BodyMD: "看到了边界", Tags: []string{"验证", "验证"}, Status: "published", HappenedAt: time.Date(2026, 10, 2, 12, 0, 0, 0, time.UTC)}
	if err := input.Validate(); err != nil {
		t.Fatal(err)
	}
	published, err := repo.Create(context.Background(), input, "<p>看到了边界</p>")
	if err != nil {
		t.Fatal(err)
	}
	if len(published.Tags) != 1 || published.Tags[0] != "验证" {
		t.Fatalf("tags = %#v", published.Tags)
	}
	draft := WriteInput{Kind: "note", Title: "私有札记", Status: "draft", HappenedAt: time.Date(2026, 10, 3, 12, 0, 0, 0, time.UTC)}
	if err := draft.Validate(); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.Create(context.Background(), draft, ""); err != nil {
		t.Fatal(err)
	}
	if err := (&WriteInput{Kind: "progress", Title: "没有项目"}).Validate(); err == nil {
		t.Fatal("progress without a project was accepted")
	}

	router := gin.New()
	NewHandler(repo).RegisterPublicRoutes(router.Group("/api"))
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/notes?project_id=1", nil))
	if rec.Code != 200 || !strings.Contains(rec.Body.String(), "公开札记") || strings.Contains(rec.Body.String(), "私有札记") {
		t.Fatalf("public notes: %d %s", rec.Code, rec.Body.String())
	}
}

func TestMigrateLegacyNotesAndProjects(t *testing.T) {
	db, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "legacy.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.Exec(legacyFixture); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"2026-11-12-project-pages.sql", "2026-11-12-drop-legacy.sql"} {
		script, err := os.ReadFile(filepath.Join("..", "..", "..", "database", "sqlite", name))
		if err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(string(script)); err != nil {
			t.Fatalf("%s: %v", name, err)
		}
	}
	var notes, progress, tags int
	if err := db.QueryRow("SELECT COUNT(*), SUM(kind = 'progress') FROM notes").Scan(&notes, &progress); err != nil {
		t.Fatal(err)
	}
	if notes != 3 || progress != 1 {
		t.Fatalf("notes = %d, progress = %d", notes, progress)
	}
	if err := db.QueryRow("SELECT COUNT(*) FROM tags").Scan(&tags); err != nil || tags != 1 {
		t.Fatalf("tags = %d, %v", tags, err)
	}
	var body, status string
	if err := db.QueryRow("SELECT body_md, status FROM notes WHERE title = '旧札记'").Scan(&body, &status); err != nil {
		t.Fatal(err)
	}
	if status != "published" || !strings.Contains(body, "## 观察") {
		t.Fatalf("migrated note = %s %s", status, body)
	}
	var column string
	err = db.QueryRow("SELECT name FROM pragma_table_info('projects') WHERE name = 'current_work'").Scan(&column)
	if err != sql.ErrNoRows {
		t.Fatalf("current_work still present: %v %s", err, column)
	}
	err = db.QueryRow("SELECT name FROM pragma_table_info('project_artifacts') WHERE name = 'storage_path'").Scan(&column)
	if err != sql.ErrNoRows {
		t.Fatalf("storage_path still present: %v %s", err, column)
	}
}

func openNoteRepo(t *testing.T) *Repository {
	t.Helper()
	db, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "notes.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	schema, err := os.ReadFile("../../../database/sqlite/schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec(string(schema)); err != nil {
		t.Fatal(err)
	}
	return NewRepository(db)
}

const legacyFixture = `
CREATE TABLE projects (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL, tagline TEXT,
  phase TEXT NOT NULL DEFAULT '', goal TEXT NOT NULL DEFAULT '', boundary TEXT NOT NULL DEFAULT '',
  closure_kind TEXT NOT NULL DEFAULT '', closure_reason TEXT NOT NULL DEFAULT '',
  repo_url TEXT, demo_url TEXT, status TEXT NOT NULL DEFAULT 'draft',
  published_at DATETIME, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, deleted_at DATETIME,
  current_work TEXT NOT NULL DEFAULT '', content_md TEXT NOT NULL DEFAULT ''
);
INSERT INTO projects (id, name, slug, status, current_work, content_md) VALUES (1, '旧项目', 'legacy', 'archived', '现在', '# readme');
CREATE TABLE project_artifacts (
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL, public_id TEXT NOT NULL, version INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT '', source_type TEXT NOT NULL, entry_path TEXT NOT NULL DEFAULT 'index.html',
  storage_path TEXT NOT NULL, size_bytes INTEGER NOT NULL DEFAULT 0, sha256 TEXT NOT NULL,
  is_published BOOLEAN NOT NULL DEFAULT false, published_at DATETIME, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO project_artifacts (id, project_id, public_id, version, source_type, storage_path, sha256) VALUES (1, 1, 'page-1', 1, 'html', 'data/project-artifacts/page-1', 'abc');
CREATE TABLE observatory_notes (
  id INTEGER PRIMARY KEY, public_id TEXT, project_id INTEGER, title TEXT NOT NULL,
  content_md TEXT NOT NULL DEFAULT '', question TEXT NOT NULL DEFAULT '', observation TEXT NOT NULL DEFAULT '',
  conclusion TEXT NOT NULL DEFAULT '', next_step TEXT NOT NULL DEFAULT '', tags TEXT NOT NULL DEFAULT '[]',
  visibility TEXT NOT NULL DEFAULT 'private', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, deleted_at DATETIME
);
INSERT INTO observatory_notes (id, title, observation, tags, visibility, project_id, created_at, updated_at) VALUES (1, '旧札记', '边界不对', '["验证"]', 'public', 1, '2026-09-01 10:00:00', '2026-09-01 10:00:00');
CREATE TABLE builds (
  id INTEGER PRIMARY KEY, public_id TEXT, project_id INTEGER, name TEXT NOT NULL,
  one_liner TEXT NOT NULL DEFAULT '', latest_progress TEXT NOT NULL DEFAULT '', next_step TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft', progressed_at DATETIME, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, deleted_at DATETIME
);
INSERT INTO builds (id, project_id, name, latest_progress, next_step, status, progressed_at, created_at, updated_at) VALUES (1, 1, '旧进展', '接通了', '下一步', 'published', '2026-10-01 10:00:00', '2026-10-01 10:00:00', '2026-10-01 10:00:00');
INSERT INTO builds (id, name, one_liner, status, created_at, updated_at) VALUES (2, '未归属', '改版前的记录', 'draft', '2026-08-01 10:00:00', '2026-08-01 10:00:00');
`
