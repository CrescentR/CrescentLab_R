package projects

import (
	"archive/zip"
	"context"
	"database/sql"
	"os"
	"path/filepath"
	"strings"
	"testing"

	_ "modernc.org/sqlite"
)

func TestExtractArtifactZIP(t *testing.T) {
	source := filepath.Join(t.TempDir(), "site.zip")
	file, err := os.Create(source)
	if err != nil {
		t.Fatal(err)
	}
	writer := zip.NewWriter(file)
	entry, err := writer.Create("index.html")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := entry.Write([]byte("<h1>demo</h1>")); err != nil {
		t.Fatal(err)
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	if err := file.Close(); err != nil {
		t.Fatal(err)
	}

	target := t.TempDir()
	if err := extractArtifactZIP(source, target); err != nil {
		t.Fatalf("extract valid artifact: %v", err)
	}
	if _, err := os.Stat(filepath.Join(target, "index.html")); err != nil {
		t.Fatalf("expected index.html: %v", err)
	}
}

func TestExtractArtifactZIPRejectsTraversal(t *testing.T) {
	source := filepath.Join(t.TempDir(), "unsafe.zip")
	file, err := os.Create(source)
	if err != nil {
		t.Fatal(err)
	}
	writer := zip.NewWriter(file)
	if _, err := writer.Create("../outside.html"); err != nil {
		t.Fatal(err)
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	if err := file.Close(); err != nil {
		t.Fatal(err)
	}

	if err := extractArtifactZIP(source, t.TempDir()); err == nil {
		t.Fatal("expected traversal ZIP to be rejected")
	}
}

func TestArtifactVersionsPublishAndRollback(t *testing.T) {
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	schema, err := os.ReadFile("../../../database/sqlite/schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(string(schema)); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec("INSERT INTO projects (id, name, slug, phase, status) VALUES (1, 'Demo', 'demo', 'live', 'published')"); err != nil {
		t.Fatal(err)
	}

	repository := NewRepository(db, "sqlite")
	root := t.TempDir()
	repository.SetPagesRoot(root)
	first, err := repository.CreateArtifact(context.Background(), 1, "first", "index.html", strings.NewReader("<h1>first</h1>"))
	if err != nil {
		t.Fatal(err)
	}
	second, err := repository.CreateArtifact(context.Background(), 1, "second", "index.html", strings.NewReader("<h1>second</h1>"))
	if err != nil {
		t.Fatal(err)
	}
	if first.Version != 1 || second.Version != 2 {
		t.Fatalf("versions = %d, %d; want 1, 2", first.Version, second.Version)
	}
	if _, err := repository.PublishArtifact(context.Background(), 1, second.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := repository.PublishArtifact(context.Background(), 1, first.ID); err != nil {
		t.Fatal(err)
	}
	path, err := repository.PublishedArtifactFile(context.Background(), "demo", "index.html")
	if err != nil {
		t.Fatal(err)
	}
	content, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if string(content) != "<h1>first</h1>" {
		t.Fatalf("published content = %q, want first version", content)
	}
}
