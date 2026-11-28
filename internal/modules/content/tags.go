package content

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"unicode/utf8"

	platformhttp "CrescentLab_R/internal/platform/http"
	"github.com/gin-gonic/gin"
)

var (
	ErrTagNotFound      = errors.New("tag not found")
	ErrTagNameConflict  = errors.New("tag name already exists")
	ErrTagInUse         = errors.New("tag is still referenced")
	ErrCollectionNotFound = errors.New("collection not found")
)

// Tag 是与札记、长文共用的标签实体。
type Tag struct {
	ID           int64  `json:"id"`
	Name         string `json:"name"`
	Slug         string `json:"slug"`
	ArticleCount int    `json:"article_count"`
	NoteCount    int    `json:"note_count"`
}

type tagInput struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
	Slug string `json:"slug"`
}

func (h *Handler) RegisterTagRoutes(admin *gin.RouterGroup) {
	admin.GET("/tags", h.listTags)
	admin.POST("/tags", h.createTag)
	admin.POST("/tags/update", h.updateTag)
	admin.POST("/tags/delete", h.deleteTag)
}

func validateTagInput(input tagInput) error {
	name := strings.TrimSpace(input.Name)
	if name == "" || utf8.RuneCountInString(name) > 80 {
		return errors.New("tag name is required and must not exceed 80 characters")
	}
	input.Slug = strings.TrimSpace(input.Slug)
	if input.Slug == "" {
		input.Slug = slugifyTagName(name)
	}
	if !slugPattern.MatchString(input.Slug) {
		return errors.New("tag slug must contain only lowercase letters, numbers, and hyphens")
	}
	return nil
}

func slugifyTagName(name string) string {
	value := strings.ToLower(strings.TrimSpace(name))
	var b strings.Builder
	for _, r := range value {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			b.WriteRune(r)
		case r == ' ' || r == '_' || r == '-' || r == '，' || r == ',':
			if b.Len() > 0 && b.String()[b.Len()-1] != '-' {
				b.WriteByte('-')
			}
		}
	}
	out := strings.Trim(b.String(), "-")
	if out == "" {
		return "tag"
	}
	return out
}

func (r *Repository) ListTags(ctx context.Context, search string) ([]Tag, error) {
	where := "1=1"
	args := []any{}
	if text := strings.TrimSpace(search); text != "" {
		where += " AND (t.name LIKE ? OR t.slug LIKE ?)"
		pattern := "%" + text + "%"
		args = append(args, pattern, pattern)
	}
	articleCount := `(SELECT COUNT(*) FROM article_tags at JOIN articles a ON a.id = at.article_id AND a.deleted_at IS NULL WHERE at.tag_id = t.id)`
	noteCount := `(SELECT COUNT(*) FROM note_tags nt JOIN notes n ON n.id = nt.note_id AND n.deleted_at IS NULL WHERE nt.tag_id = t.id)`
	query := fmt.Sprintf(`SELECT t.id, t.name, t.slug, %s, %s FROM tags t WHERE %s ORDER BY t.name ASC`, articleCount, noteCount, where)
	if r.driver == "postgres" {
		query = convertPlaceholders(query)
	}
	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("list tags: %w", err)
	}
	defer rows.Close()
	items := make([]Tag, 0)
	for rows.Next() {
		var item Tag
		if err := rows.Scan(&item.ID, &item.Name, &item.Slug, &item.ArticleCount, &item.NoteCount); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (r *Repository) CreateTag(ctx context.Context, input tagInput) (Tag, error) {
	if err := validateTagInput(input); err != nil {
		return Tag{}, err
	}
	name := strings.TrimSpace(input.Name)
	slug := strings.TrimSpace(input.Slug)
	if slug == "" {
		slug = slugifyTagName(name)
	}
	if taken, err := r.tagNameExists(ctx, name, 0); err != nil {
		return Tag{}, err
	} else if taken {
		return Tag{}, ErrTagNameConflict
	}

	query := "INSERT INTO tags (name, slug) VALUES (?, ?)"
	if r.driver == "postgres" {
		query = convertPlaceholders(query) + " RETURNING id"
		var id int64
		if err := r.db.QueryRowContext(ctx, query, name, slug).Scan(&id); err != nil {
			return Tag{}, normalizeTagWriteError("create tag", err)
		}
		return r.tagByID(ctx, id)
	}
	result, err := r.db.ExecContext(ctx, query, name, slug)
	if err != nil {
		return Tag{}, normalizeTagWriteError("create tag", err)
	}
	id, err := result.LastInsertId()
	if err != nil {
		return Tag{}, err
	}
	return r.tagByID(ctx, id)
}

func (r *Repository) UpdateTag(ctx context.Context, input tagInput) (Tag, error) {
	if input.ID < 1 {
		return Tag{}, errors.New("invalid tag id")
	}
	if err := validateTagInput(input); err != nil {
		return Tag{}, err
	}
	name := strings.TrimSpace(input.Name)
	slug := strings.TrimSpace(input.Slug)
	if slug == "" {
		slug = slugifyTagName(name)
	}
	if taken, err := r.tagNameExists(ctx, name, input.ID); err != nil {
		return Tag{}, err
	} else if taken {
		return Tag{}, ErrTagNameConflict
	}

	query := "UPDATE tags SET name = ?, slug = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
	if r.driver == "postgres" {
		query = convertPlaceholders(query)
	}
	result, err := r.db.ExecContext(ctx, query, name, slug, input.ID)
	if err != nil {
		return Tag{}, normalizeTagWriteError("update tag", err)
	}
	affected, _ := result.RowsAffected()
	if affected == 0 {
		return Tag{}, ErrTagNotFound
	}
	return r.tagByID(ctx, input.ID)
}

func (r *Repository) DeleteTag(ctx context.Context, id int64) error {
	if id < 1 {
		return errors.New("invalid tag id")
	}
	countQuery := `SELECT
		(SELECT COUNT(*) FROM article_tags WHERE tag_id = ?) +
		(SELECT COUNT(*) FROM note_tags WHERE tag_id = ?)`
	if r.driver == "postgres" {
		countQuery = convertPlaceholders(countQuery)
	}
	var refs int
	if err := r.db.QueryRowContext(ctx, countQuery, id, id).Scan(&refs); err != nil {
		return err
	}
	if refs > 0 {
		return ErrTagInUse
	}
	query := "DELETE FROM tags WHERE id = ?"
	if r.driver == "postgres" {
		query = convertPlaceholders(query)
	}
	result, err := r.db.ExecContext(ctx, query, id)
	if err != nil {
		return fmt.Errorf("delete tag: %w", err)
	}
	affected, _ := result.RowsAffected()
	if affected == 0 {
		return ErrTagNotFound
	}
	return nil
}

func (r *Repository) tagByID(ctx context.Context, id int64) (Tag, error) {
	items, err := r.ListTags(ctx, "")
	if err != nil {
		return Tag{}, err
	}
	for _, item := range items {
		if item.ID == id {
			return item, nil
		}
	}
	return Tag{}, sql.ErrNoRows
}

func (r *Repository) tagNameExists(ctx context.Context, name string, exceptID int64) (bool, error) {
	query := "SELECT COUNT(*) FROM tags WHERE LOWER(name) = LOWER(?) AND id <> ?"
	if r.driver == "postgres" {
		query = convertPlaceholders(query)
	}
	var count int
	if err := r.db.QueryRowContext(ctx, query, strings.TrimSpace(name), exceptID).Scan(&count); err != nil {
		return false, err
	}
	return count > 0, nil
}

func normalizeTagWriteError(operation string, err error) error {
	out := normalizeArticleWriteError(operation, err)
	if errors.Is(out, ErrSlugConflict) {
		return fmt.Errorf("%s: %w", operation, ErrTagNameConflict)
	}
	return out
}

func (h *Handler) listTags(c *gin.Context) {
	items, err := h.repo.ListTags(c.Request.Context(), c.Query("search"))
	if err != nil {
		platformhttp.WriteError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": items})
}

func (h *Handler) createTag(c *gin.Context) {
	var input tagInput
	if err := c.ShouldBindJSON(&input); err != nil {
		platformhttp.WriteError(c, platformhttp.ValidationError("invalid request body"))
		return
	}
	item, err := h.repo.CreateTag(c.Request.Context(), input)
	if err != nil {
		writeTagMutationError(c, err)
		return
	}
	c.JSON(http.StatusCreated, item)
}

func (h *Handler) updateTag(c *gin.Context) {
	var input tagInput
	if err := c.ShouldBindJSON(&input); err != nil || input.ID < 1 {
		platformhttp.WriteError(c, platformhttp.ValidationError("invalid tag request"))
		return
	}
	item, err := h.repo.UpdateTag(c.Request.Context(), input)
	if err != nil {
		writeTagMutationError(c, err)
		return
	}
	c.JSON(http.StatusOK, item)
}

func (h *Handler) deleteTag(c *gin.Context) {
	var input struct {
		ID int64 `json:"id"`
	}
	if err := c.ShouldBindJSON(&input); err != nil || input.ID < 1 {
		platformhttp.WriteError(c, platformhttp.ValidationError("invalid tag id"))
		return
	}
	if err := h.repo.DeleteTag(c.Request.Context(), input.ID); err != nil {
		writeTagMutationError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true})
}

func writeTagMutationError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrTagNameConflict):
		platformhttp.WriteError(c, platformhttp.Conflict(err.Error()))
	case errors.Is(err, ErrTagInUse):
		platformhttp.WriteError(c, platformhttp.Conflict(err.Error()))
	case errors.Is(err, ErrTagNotFound):
		platformhttp.WriteError(c, platformhttp.NotFound(err.Error()))
	default:
		platformhttp.WriteError(c, err)
	}
}
