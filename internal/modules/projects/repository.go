package projects

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"github.com/lib/pq"
	"modernc.org/sqlite"
	sqlite3 "modernc.org/sqlite/lib"
)

var ErrProjectSlugConflict = errors.New("project slug already exists")

type Repository struct {
	db        *sql.DB
	driver    string
	pagesRoot string
}

func NewRepository(db *sql.DB, driver ...string) *Repository {
	d := "sqlite"
	if len(driver) > 0 && driver[0] != "" {
		d = driver[0]
	}
	return &Repository{db: db, driver: d, pagesRoot: "data/project-artifacts"}
}

func (r *Repository) SetPagesRoot(root string) {
	if strings.TrimSpace(root) != "" {
		r.pagesRoot = root
	}
}

func (r *Repository) List(ctx context.Context, public bool) ([]Project, error) {
	items := make([]Project, 0)
	rows, err := r.db.QueryContext(ctx, r.projectSelect(public, ""))
	if err != nil {
		return nil, fmt.Errorf("list projects: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		item, err := scanProject(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (r *Repository) GetByID(ctx context.Context, id int64) (Project, error) {
	return scanProject(r.db.QueryRowContext(ctx, r.projectSelect(false, " AND p.id = ?"), id))
}

func (r *Repository) GetPublishedBySlug(ctx context.Context, slug string) (Project, error) {
	return scanProject(r.db.QueryRowContext(ctx, r.projectSelect(true, " AND p.slug = ?"), slug))
}

func (r *Repository) Create(ctx context.Context, input CreateInput) (Project, error) {
	query := "INSERT INTO projects (name, slug, phase, status) VALUES (?, ?, ?, 'draft')"
	if r.driver == "postgres" {
		query = convertPlaceholders(query) + " RETURNING id"
	}
	var id int64
	var err error
	if r.driver == "postgres" {
		err = r.db.QueryRowContext(ctx, query, input.Name, input.Slug, input.Phase).Scan(&id)
	} else {
		var result sql.Result
		result, err = r.db.ExecContext(ctx, query, input.Name, input.Slug, input.Phase)
		if err == nil {
			id, err = result.LastInsertId()
		}
	}
	if err != nil {
		return Project{}, normalizeProjectWriteError("create project", err)
	}
	return r.GetByID(ctx, id)
}

func (r *Repository) Update(ctx context.Context, id int64, input UpdateInput) (Project, error) {
	query := `UPDATE projects SET name = ?, slug = ?, tagline = ?, phase = ?, goal = ?, boundary = ?, closure_kind = ?, closure_reason = ?, repo_url = ?, demo_url = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND deleted_at IS NULL`
	if r.driver == "postgres" {
		query = convertPlaceholders(query)
	}
	result, err := r.db.ExecContext(ctx, query, input.Name, input.Slug, input.Tagline, input.Phase, input.Goal, input.Boundary, input.ClosureKind, input.ClosureReason, input.RepoURL, input.DemoURL, id)
	if err != nil {
		return Project{}, normalizeProjectWriteError("update project", err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return Project{}, err
	}
	if affected == 0 {
		return Project{}, sql.ErrNoRows
	}
	return r.GetByID(ctx, id)
}

func (r *Repository) Publish(ctx context.Context, id int64) (Project, error) {
	query := `UPDATE projects SET status = 'published', published_at = COALESCE(published_at, CURRENT_TIMESTAMP), updated_at = CURRENT_TIMESTAMP WHERE id = ? AND deleted_at IS NULL`
	return r.changeStatus(ctx, id, query)
}

func (r *Repository) Unpublish(ctx context.Context, id int64) (Project, error) {
	query := `UPDATE projects SET status = 'draft', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND deleted_at IS NULL`
	return r.changeStatus(ctx, id, query)
}

func (r *Repository) changeStatus(ctx context.Context, id int64, query string) (Project, error) {
	if r.driver == "postgres" {
		query = convertPlaceholders(query)
	}
	result, err := r.db.ExecContext(ctx, query, id)
	if err != nil {
		return Project{}, fmt.Errorf("change project status: %w", err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return Project{}, err
	}
	if affected == 0 {
		return Project{}, sql.ErrNoRows
	}
	return r.GetByID(ctx, id)
}

// SoftDelete 软删除项目：进展一起软删除，札记和长文解除关联后保留，页面文件留在磁盘。
func (r *Repository) SoftDelete(ctx context.Context, id int64) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	statements := []string{
		"UPDATE notes SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE project_id = ? AND kind = 'progress' AND deleted_at IS NULL",
		"UPDATE notes SET project_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE project_id = ? AND kind = 'note' AND deleted_at IS NULL",
		"UPDATE articles SET project_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE project_id = ? AND deleted_at IS NULL",
		"UPDATE projects SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND deleted_at IS NULL",
	}
	for index, statement := range statements {
		if r.driver == "postgres" {
			statement = convertPlaceholders(statement)
		}
		result, err := tx.ExecContext(ctx, statement, id)
		if err != nil {
			return fmt.Errorf("delete project: %w", err)
		}
		if index == len(statements)-1 {
			affected, err := result.RowsAffected()
			if err != nil {
				return err
			}
			if affected == 0 {
				return sql.ErrNoRows
			}
		}
	}
	return tx.Commit()
}

func (r *Repository) LinkedArticles(ctx context.Context, projectID int64) ([]LinkedArticle, error) {
	query := "SELECT id, title, slug, status, COALESCE(published_at, created_at) FROM articles WHERE project_id = ? AND deleted_at IS NULL ORDER BY COALESCE(published_at, created_at) DESC, id DESC"
	if r.driver == "postgres" {
		query = convertPlaceholders(query)
	}
	rows, err := r.db.QueryContext(ctx, query, projectID)
	if err != nil {
		return nil, fmt.Errorf("list linked articles: %w", err)
	}
	defer rows.Close()
	items := make([]LinkedArticle, 0)
	for rows.Next() {
		var item LinkedArticle
		if err := rows.Scan(&item.ID, &item.Title, &item.Slug, &item.Status, &item.Date); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (r *Repository) projectSelect(public bool, extra string) string {
	progress := "n.deleted_at IS NULL AND n.kind = 'progress'"
	where := "p.deleted_at IS NULL" + extra
	if public {
		progress += " AND n.status = 'published'"
		where += " AND p.status = 'published'"
	}
	query := `SELECT p.id, p.name, p.slug, COALESCE(p.tagline, ''), p.phase, p.goal, p.boundary, p.closure_kind, p.closure_reason, COALESCE(p.repo_url, ''), COALESCE(p.demo_url, ''), p.status, p.published_at, p.created_at, p.updated_at, lp.id, lp.title, lp.next_step, lp.happened_at, EXISTS(SELECT 1 FROM project_artifacts a WHERE a.project_id = p.id AND a.is_published = true)
FROM projects p
LEFT JOIN notes lp ON lp.id = (SELECT n.id FROM notes n WHERE n.project_id = p.id AND ` + progress + ` ORDER BY n.happened_at DESC, n.id DESC LIMIT 1)
WHERE ` + where + `
ORDER BY CASE p.phase WHEN 'research' THEN 0 WHEN 'building' THEN 1 WHEN 'live' THEN 2 WHEN 'waning' THEN 3 ELSE 4 END, p.updated_at DESC, p.id DESC`
	if r.driver == "postgres" {
		return convertPlaceholders(query)
	}
	return query
}

type projectScanner interface{ Scan(...any) error }

func scanProject(scanner projectScanner) (Project, error) {
	var project Project
	var publishedAt sql.NullTime
	var progressID sql.NullInt64
	var progressTitle, progressNext sql.NullString
	var progressAt sql.NullTime
	if err := scanner.Scan(
		&project.ID, &project.Name, &project.Slug, &project.Tagline, &project.Phase, &project.Goal, &project.Boundary,
		&project.ClosureKind, &project.ClosureReason, &project.RepoURL, &project.DemoURL, &project.Status,
		&publishedAt, &project.CreatedAt, &project.UpdatedAt,
		&progressID, &progressTitle, &progressNext, &progressAt, &project.HasPage,
	); err != nil {
		return Project{}, err
	}
	if publishedAt.Valid {
		project.PublishedAt = &publishedAt.Time
	}
	if progressID.Valid {
		project.LatestProgress = &LatestProgress{ID: progressID.Int64, Title: progressTitle.String, NextStep: progressNext.String, HappenedAt: progressAt.Time}
	}
	return project, nil
}

func normalizeProjectWriteError(operation string, err error) error {
	var pqErr *pq.Error
	if errors.As(err, &pqErr) && pqErr.Code == "23505" {
		return fmt.Errorf("%s: %w", operation, ErrProjectSlugConflict)
	}
	var sqliteErr *sqlite.Error
	if errors.As(err, &sqliteErr) && sqliteErr.Code() == sqlite3.SQLITE_CONSTRAINT_UNIQUE {
		return fmt.Errorf("%s: %w", operation, ErrProjectSlugConflict)
	}
	return fmt.Errorf("%s: %w", operation, err)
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
