package projects

import (
	"context"
	"database/sql"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestPublicProjectLifecycleAndPersistence(t *testing.T) {
	repo := openProjectRepo(t)
	created, err := repo.Create(context.Background(), CreateInput{Name: "构建中的项目", Slug: "building-project", Phase: "building"})
	if err != nil {
		t.Fatal(err)
	}
	if created.Status != statusDraft || created.Phase != "building" {
		t.Fatalf("created = %+v", created)
	}
	if _, err := repo.Update(context.Background(), created.ID, UpdateInput{Name: created.Name, Slug: created.Slug, Phase: "building", Goal: "验证目标", Boundary: "限定边界"}); err != nil {
		t.Fatal(err)
	}
	published, err := repo.Publish(context.Background(), created.ID)
	if err != nil {
		t.Fatal(err)
	}
	if published.Status != statusPublished || published.PublishedAt == nil || published.Goal != "验证目标" {
		t.Fatalf("published = %+v", published)
	}
	closed, err := repo.Create(context.Background(), CreateInput{Name: "已放弃项目", Slug: "closed-project", Phase: "research"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := repo.Update(context.Background(), closed.ID, UpdateInput{Name: closed.Name, Slug: closed.Slug, Phase: "waning", ClosureKind: "abandoned", ClosureReason: "验证后不再投入"}); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.Publish(context.Background(), closed.ID); err != nil {
		t.Fatal(err)
	}
	draft, err := repo.Create(context.Background(), CreateInput{Name: "私有草稿", Slug: "private-draft", Phase: "research"})
	if err != nil {
		t.Fatal(err)
	}

	router := gin.New()
	NewHandler(repo, nil).RegisterPublicRoutes(router.Group("/api"))
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/projects", nil))
	if rec.Code != 200 || !strings.Contains(rec.Body.String(), "已放弃项目") || strings.Contains(rec.Body.String(), "私有草稿") {
		t.Fatalf("public list: %d %s", rec.Code, rec.Body.String())
	}
	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/projects/closed-project", nil))
	if rec.Code != 200 || !strings.Contains(rec.Body.String(), "验证后不再投入") {
		t.Fatalf("closed detail: %d %s", rec.Code, rec.Body.String())
	}
	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/projects/"+draft.Slug, nil))
	if rec.Code != http.StatusNotFound {
		t.Fatalf("draft detail = %d", rec.Code)
	}

	kept, err := repo.Update(context.Background(), published.ID, UpdateInput{Name: "改名后仍公开", Slug: published.Slug, Phase: "building", Goal: "验证目标", Boundary: "限定边界"})
	if err != nil {
		t.Fatal(err)
	}
	if kept.Status != statusPublished || kept.PublishedAt == nil || !kept.PublishedAt.Equal(*published.PublishedAt) {
		t.Fatalf("update changed publication: before %v after %+v", published.PublishedAt, kept)
	}
}

func TestProjectLifecycleRejectsMissingReasons(t *testing.T) {
	for _, input := range []UpdateInput{
		{Name: "项目", Slug: "project", Phase: "waning"},
		{Name: "项目", Slug: "project", Phase: "building", ClosureReason: "原因"},
		{Name: "项目", Slug: "project", Phase: "invalid"},
	} {
		if err := input.Validate(false); err == nil {
			t.Fatalf("expected validation failure: %+v", input)
		}
	}
	if err := (&CreateInput{Name: "项目", Slug: "project"}).Validate(); err == nil {
		t.Fatal("create requires a phase")
	}
	published := UpdateInput{Name: "项目", Slug: "project", Phase: ""}
	if err := published.Validate(true); err == nil {
		t.Fatal("published project requires a phase")
	}
}

func TestDeleteProjectDetachesNotesAndArticles(t *testing.T) {
	repo := openProjectRepo(t)
	if _, err := repo.db.Exec("INSERT INTO projects (id, name, slug, phase) VALUES (1, '线索', 'thread', 'research')"); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.db.Exec("INSERT INTO notes (kind, title, project_id, status, happened_at) VALUES ('progress', '进展', 1, 'published', '2026-10-01 10:00:00'), ('note', '札记', 1, 'published', '2026-10-02 10:00:00')"); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.db.Exec("INSERT INTO articles (title, slug, project_id) VALUES ('长文', 'essay', 1)"); err != nil {
		t.Fatal(err)
	}
	if err := repo.SoftDelete(context.Background(), 1); err != nil {
		t.Fatal(err)
	}
	var progressDeleted, noteProject sql.NullInt64
	var articleProject sql.NullInt64
	if err := repo.db.QueryRow("SELECT deleted_at IS NOT NULL FROM notes WHERE title = '进展'").Scan(&progressDeleted); err != nil || !progressDeleted.Valid || progressDeleted.Int64 != 1 {
		t.Fatalf("progress deleted = %v, %v", progressDeleted, err)
	}
	if err := repo.db.QueryRow("SELECT project_id FROM notes WHERE title = '札记'").Scan(&noteProject); err != nil || noteProject.Valid {
		t.Fatalf("note project = %v, %v", noteProject, err)
	}
	if err := repo.db.QueryRow("SELECT project_id FROM articles WHERE slug = 'essay'").Scan(&articleProject); err != nil || articleProject.Valid {
		t.Fatalf("article project = %v, %v", articleProject, err)
	}
}

func openProjectRepo(t *testing.T) *Repository {
	t.Helper()
	db, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "projects.db"))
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
