package notes

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"CrescentLab_R/internal/shared/projectref"
)

type Repository struct {
	db     *sql.DB
	driver string
}

func NewRepository(db *sql.DB, driver ...string) *Repository {
	d := "sqlite"
	if len(driver) > 0 && driver[0] != "" {
		d = driver[0]
	}
	return &Repository{db: db, driver: d}
}

func (r *Repository) List(ctx context.Context, filter ListFilter) ([]Note, error) {
	where := []string{"deleted_at IS NULL"}
	args := []any{}
	if filter.Public {
		where = append(where, "status = 'published'")
	} else if filter.Status != "" {
		where = append(where, "status = ?")
		args = append(args, filter.Status)
	}
	if filter.Kind != "" {
		where = append(where, "kind = ?")
		args = append(args, filter.Kind)
	}
	if filter.ProjectID != nil {
		where = append(where, "project_id = ?")
		args = append(args, *filter.ProjectID)
	}
	if text := strings.TrimSpace(filter.Search); text != "" {
		where = append(where, "(title LIKE ? OR body_md LIKE ?)")
		pattern := "%" + text + "%"
		args = append(args, pattern, pattern)
	}
	query := "SELECT id, project_id, kind, title, body_md, next_step, status, happened_at, created_at, updated_at, " + r.tagsColumn() + " FROM notes WHERE " + strings.Join(where, " AND ") + " ORDER BY happened_at DESC, id DESC"
	if r.driver == "postgres" {
		query = convertPlaceholders(query)
	}
	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("list notes: %w", err)
	}
	defer rows.Close()
	items := make([]Note, 0)
	for rows.Next() {
		item, err := scanNote(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (r *Repository) Get(ctx context.Context, id int64) (Note, error) {
	query := "SELECT id, project_id, kind, title, body_md, next_step, status, happened_at, created_at, updated_at, " + r.tagsColumn() + " FROM notes WHERE id = ? AND deleted_at IS NULL"
	if r.driver == "postgres" {
		query = convertPlaceholders(query)
	}
	return scanNote(r.db.QueryRowContext(ctx, query, id))
}

func (r *Repository) Create(ctx context.Context, input WriteInput, bodyHTML string) (Note, error) {
	if err := projectref.Validate(ctx, r.db, r.driver, input.ProjectID); err != nil {
		return Note{}, err
	}
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return Note{}, err
	}
	defer tx.Rollback()

	query := "INSERT INTO notes (public_id, project_id, kind, title, body_md, body_html, next_step, status, happened_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
	if r.driver == "postgres" {
		query = convertPlaceholders(query) + " RETURNING id"
	}
	args := []any{newPublicID(), input.ProjectID, input.Kind, input.Title, input.BodyMD, bodyHTML, input.NextStep, input.Status, input.HappenedAt}
	var id int64
	if r.driver == "postgres" {
		err = tx.QueryRowContext(ctx, query, args...).Scan(&id)
	} else {
		var result sql.Result
		result, err = tx.ExecContext(ctx, query, args...)
		if err == nil {
			id, err = result.LastInsertId()
		}
	}
	if err != nil {
		return Note{}, fmt.Errorf("create note: %w", err)
	}
	if err := r.replaceTags(ctx, tx, id, input.Tags); err != nil {
		return Note{}, err
	}
	if err := tx.Commit(); err != nil {
		return Note{}, err
	}
	return r.Get(ctx, id)
}

func (r *Repository) Update(ctx context.Context, id int64, input WriteInput, bodyHTML string) (Note, error) {
	if err := projectref.Validate(ctx, r.db, r.driver, input.ProjectID); err != nil {
		return Note{}, err
	}
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return Note{}, err
	}
	defer tx.Rollback()

	query := `UPDATE notes SET project_id = ?, kind = ?, title = ?, body_md = ?, body_html = ?, next_step = ?, status = ?, happened_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND deleted_at IS NULL`
	if r.driver == "postgres" {
		query = convertPlaceholders(query)
	}
	result, err := tx.ExecContext(ctx, query, input.ProjectID, input.Kind, input.Title, input.BodyMD, bodyHTML, input.NextStep, input.Status, input.HappenedAt, id)
	if err != nil {
		return Note{}, fmt.Errorf("update note: %w", err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return Note{}, err
	}
	if affected == 0 {
		return Note{}, sql.ErrNoRows
	}
	if err := r.replaceTags(ctx, tx, id, input.Tags); err != nil {
		return Note{}, err
	}
	if err := tx.Commit(); err != nil {
		return Note{}, err
	}
	return r.Get(ctx, id)
}

func (r *Repository) SoftDelete(ctx context.Context, id int64) error {
	query := "UPDATE notes SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND deleted_at IS NULL"
	if r.driver == "postgres" {
		query = convertPlaceholders(query)
	}
	result, err := r.db.ExecContext(ctx, query, id)
	if err != nil {
		return fmt.Errorf("delete note: %w", err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if affected == 0 {
		return sql.ErrNoRows
	}
	return nil
}

func (r *Repository) replaceTags(ctx context.Context, tx *sql.Tx, noteID int64, tags []string) error {
	clear := "DELETE FROM note_tags WHERE note_id = ?"
	if r.driver == "postgres" {
		clear = convertPlaceholders(clear)
	}
	if _, err := tx.ExecContext(ctx, clear, noteID); err != nil {
		return fmt.Errorf("clear note tags: %w", err)
	}
	for _, name := range tags {
		tagID, err := r.ensureTag(ctx, tx, name)
		if err != nil {
			return err
		}
		link := "INSERT INTO note_tags (note_id, tag_id) VALUES (?, ?)"
		if r.driver == "postgres" {
			link = convertPlaceholders(link)
		}
		if _, err := tx.ExecContext(ctx, link, noteID, tagID); err != nil {
			return fmt.Errorf("link note tag: %w", err)
		}
	}
	return nil
}

func (r *Repository) ensureTag(ctx context.Context, tx *sql.Tx, name string) (int64, error) {
	query := "SELECT id FROM tags WHERE name = ?"
	if r.driver == "postgres" {
		query = convertPlaceholders(query)
	}
	var id int64
	err := tx.QueryRowContext(ctx, query, name).Scan(&id)
	if err == nil {
		return id, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return 0, err
	}
	insert := "INSERT INTO tags (name, slug) VALUES (?, ?)"
	if r.driver == "postgres" {
		if err := tx.QueryRowContext(ctx, convertPlaceholders(insert)+" RETURNING id", name, name).Scan(&id); err != nil {
			return 0, fmt.Errorf("create tag: %w", err)
		}
		return id, nil
	}
	result, err := tx.ExecContext(ctx, insert, name, name)
	if err != nil {
		return 0, fmt.Errorf("create tag: %w", err)
	}
	return result.LastInsertId()
}

func (r *Repository) tagsColumn() string {
	if r.driver == "postgres" {
		return `(SELECT string_agg(t.name, chr(31) ORDER BY t.name) FROM note_tags nt JOIN tags t ON t.id = nt.tag_id WHERE nt.note_id = notes.id)`
	}
	return `(SELECT group_concat(name, char(31)) FROM (SELECT t.name AS name FROM note_tags nt JOIN tags t ON t.id = nt.tag_id WHERE nt.note_id = notes.id ORDER BY t.name))`
}

type noteScanner interface{ Scan(...any) error }

func scanNote(scanner noteScanner) (Note, error) {
	var note Note
	var tags sql.NullString
	if err := scanner.Scan(&note.ID, &note.ProjectID, &note.Kind, &note.Title, &note.BodyMD, &note.NextStep, &note.Status, &note.HappenedAt, &note.CreatedAt, &note.UpdatedAt, &tags); err != nil {
		return Note{}, err
	}
	note.Tags = []string{}
	if tags.Valid && tags.String != "" {
		note.Tags = strings.Split(tags.String, "\x1f")
	}
	return note, nil
}

func convertPlaceholders(query string) string {
	idx := 0
	var b strings.Builder
	for i := 0; i < len(query); i++ {
		if query[i] == '?' {
			idx++
			b.WriteString(fmt.Sprintf("$%d", idx))
		} else {
			b.WriteByte(query[i])
		}
	}
	return b.String()
}
