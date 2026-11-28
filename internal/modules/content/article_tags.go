package content

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"unicode/utf8"
)

var ErrInvalidCategory = errors.New("collection does not exist or is unavailable")

func (r *Repository) ValidateCategoryID(ctx context.Context, categoryID *int64) error {
	if categoryID == nil {
		return nil
	}
	if *categoryID < 1 {
		return ErrInvalidCategory
	}
	query := "SELECT COUNT(*) FROM post_categories WHERE id = ? AND deleted_at IS NULL"
	if r.driver == "postgres" {
		query = convertPlaceholders(query)
	}
	var count int
	if err := r.db.QueryRowContext(ctx, query, *categoryID).Scan(&count); err != nil {
		return err
	}
	if count == 0 {
		return ErrInvalidCategory
	}
	return nil
}

func (r *Repository) ListArticleTags(ctx context.Context, articleID int64) ([]string, error) {
	query := `SELECT t.name FROM article_tags at JOIN tags t ON t.id = at.tag_id WHERE at.article_id = ? ORDER BY t.name ASC`
	if r.driver == "postgres" {
		query = convertPlaceholders(query)
	}
	rows, err := r.db.QueryContext(ctx, query, articleID)
	if err != nil {
		return nil, fmt.Errorf("list article tags: %w", err)
	}
	defer rows.Close()
	items := make([]string, 0)
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, err
		}
		items = append(items, name)
	}
	return items, rows.Err()
}

func (r *Repository) ReplaceArticleTags(ctx context.Context, tx *sql.Tx, articleID int64, tags []string) error {
	clear := "DELETE FROM article_tags WHERE article_id = ?"
	if r.driver == "postgres" {
		clear = convertPlaceholders(clear)
	}
	exec := r.db.ExecContext
	if tx != nil {
		exec = tx.ExecContext
	}
	if _, err := exec(ctx, clear, articleID); err != nil {
		return fmt.Errorf("clear article tags: %w", err)
	}
	for _, raw := range tags {
		name := strings.TrimSpace(raw)
		if name == "" || utf8.RuneCountInString(name) > 80 {
			continue
		}
		tagID, err := r.ensureArticleTag(ctx, tx, name)
		if err != nil {
			return err
		}
		link := "INSERT INTO article_tags (article_id, tag_id) VALUES (?, ?)"
		if r.driver == "postgres" {
			link = convertPlaceholders(link)
		}
		if _, err := exec(ctx, link, articleID, tagID); err != nil {
			return fmt.Errorf("link article tag: %w", err)
		}
	}
	return nil
}

func (r *Repository) ensureArticleTag(ctx context.Context, tx *sql.Tx, name string) (int64, error) {
	query := "SELECT id FROM tags WHERE name = ?"
	if r.driver == "postgres" {
		query = convertPlaceholders(query)
	}
	var id int64
	runQuery := r.db.QueryRowContext
	if tx != nil {
		runQuery = tx.QueryRowContext
	}
	err := runQuery(ctx, query, name).Scan(&id)
	if err == nil {
		return id, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return 0, err
	}
	slug := slugifyTagName(name)
	if slug == "tag" || !slugPattern.MatchString(slug) {
		slug = strings.TrimSpace(name)
	}
	insert := "INSERT INTO tags (name, slug) VALUES (?, ?)"
	if r.driver == "postgres" {
		if err := tx.QueryRowContext(ctx, convertPlaceholders(insert)+" RETURNING id", name, slug).Scan(&id); err != nil {
			return 0, fmt.Errorf("create tag: %w", err)
		}
		return id, nil
	}
	exec := r.db.ExecContext
	if tx != nil {
		exec = tx.ExecContext
	}
	result, err := exec(ctx, insert, name, slug)
	if err != nil {
		return 0, fmt.Errorf("create tag: %w", err)
	}
	return result.LastInsertId()
}
