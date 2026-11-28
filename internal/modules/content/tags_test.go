package content

import (
	"context"
	"database/sql"
	"testing"
)

func TestRepositoryArticleTagsRoundTrip(t *testing.T) {
	db := openContentTestDB(t)
	repo := NewRepository(db)

	seedCollection(t, db, "series-a", "Series A")
	article, err := repo.Create(context.Background(), CreateInput{
		Title:      "Tagged",
		Slug:       "tagged",
		CategoryID: int64Ptr(1),
		Tags:       []string{"方法", "随笔"},
	})
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if len(article.Tags) != 2 {
		t.Fatalf("tags = %#v, want 2 items", article.Tags)
	}

	updated, err := repo.Update(context.Background(), article.ID, CreateInput{
		Title: "Tagged",
		Slug:  "tagged",
		Tags:  []string{"方法"},
	})
	if err != nil {
		t.Fatalf("Update: %v", err)
	}
	if len(updated.Tags) != 1 || updated.Tags[0] != "方法" {
		t.Fatalf("updated tags = %#v", updated.Tags)
	}
}

func TestSoftDeleteCollectionRejectsWhenReferenced(t *testing.T) {
	db := openContentTestDB(t)
	repo := NewRepository(db)
	seedCollection(t, db, "c1", "C1")
	_, err := repo.Create(context.Background(), CreateInput{Title: "A", Slug: "a", CategoryID: int64Ptr(1)})
	if err != nil {
		t.Fatalf("Create article: %v", err)
	}
	if err := repo.SoftDeleteCollection(context.Background(), 1); err != ErrCollectionInUse {
		t.Fatalf("SoftDeleteCollection err = %v, want ErrCollectionInUse", err)
	}
}

func seedCollection(t *testing.T, db *sql.DB, slug, name string) {
	t.Helper()
	if _, err := db.ExecContext(context.Background(),
		"INSERT INTO post_categories (name, slug, description, sort_order) VALUES (?, ?, '', 0)", name, slug); err != nil {
		t.Fatalf("seed collection: %v", err)
	}
}

func int64Ptr(v int64) *int64 { return &v }
