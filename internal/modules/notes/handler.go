package notes

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"

	platformhttp "CrescentLab_R/internal/platform/http"
	sharedmarkdown "CrescentLab_R/internal/shared/markdown"
)

type Handler struct {
	repo     *Repository
	renderer *sharedmarkdown.Renderer
}

func NewHandler(repo *Repository) *Handler {
	return &Handler{repo: repo, renderer: sharedmarkdown.NewRenderer()}
}

func (h *Handler) RegisterPublicRoutes(group *gin.RouterGroup) {
	group.GET("/notes", h.publicList)
}

func (h *Handler) RegisterAdminRoutes(group *gin.RouterGroup) {
	group.GET("/notes", h.adminList)
	group.POST("/notes", h.create)
	group.GET("/notes/:id", h.adminDetail)
	group.POST("/notes/:id", h.update)
	group.POST("/notes/:id/delete", h.delete)
}

func (h *Handler) publicList(c *gin.Context) {
	filter, err := parseListFilter(c)
	if err != nil {
		platformhttp.WriteError(c, err)
		return
	}
	filter.Public = true
	filter.Status = ""
	h.writeList(c, filter)
}

func (h *Handler) adminList(c *gin.Context) {
	filter, err := parseListFilter(c)
	if err != nil {
		platformhttp.WriteError(c, err)
		return
	}
	h.writeList(c, filter)
}

func (h *Handler) writeList(c *gin.Context, filter ListFilter) {
	items, err := h.repo.List(c.Request.Context(), filter)
	if err != nil {
		platformhttp.WriteError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": items, "total": len(items)})
}

func (h *Handler) adminDetail(c *gin.Context) {
	id, err := parseID(c.Param("id"))
	if err != nil {
		platformhttp.WriteError(c, err)
		return
	}
	note, err := h.repo.Get(c.Request.Context(), id)
	if err != nil {
		writeNoteError(c, err)
		return
	}
	c.JSON(http.StatusOK, note)
}

func (h *Handler) create(c *gin.Context) {
	input, html, ok := h.readInput(c)
	if !ok {
		return
	}
	note, err := h.repo.Create(c.Request.Context(), input, html)
	if err != nil {
		writeNoteError(c, err)
		return
	}
	c.JSON(http.StatusCreated, note)
}

func (h *Handler) update(c *gin.Context) {
	id, err := parseID(c.Param("id"))
	if err != nil {
		platformhttp.WriteError(c, err)
		return
	}
	input, html, ok := h.readInput(c)
	if !ok {
		return
	}
	note, err := h.repo.Update(c.Request.Context(), id, input, html)
	if err != nil {
		writeNoteError(c, err)
		return
	}
	c.JSON(http.StatusOK, note)
}

func (h *Handler) delete(c *gin.Context) {
	id, err := parseID(c.Param("id"))
	if err != nil {
		platformhttp.WriteError(c, err)
		return
	}
	if err := h.repo.SoftDelete(c.Request.Context(), id); err != nil {
		writeNoteError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *Handler) readInput(c *gin.Context) (WriteInput, string, bool) {
	var input WriteInput
	if err := json.NewDecoder(c.Request.Body).Decode(&input); err != nil {
		platformhttp.WriteError(c, platformhttp.ValidationError("invalid request body"))
		return WriteInput{}, "", false
	}
	if err := input.Validate(); err != nil {
		platformhttp.WriteError(c, platformhttp.ValidationError(err.Error()))
		return WriteInput{}, "", false
	}
	rendered, err := h.renderer.Render(input.BodyMD)
	if err != nil {
		platformhttp.WriteError(c, err)
		return WriteInput{}, "", false
	}
	return input, rendered.HTML, true
}

func parseListFilter(c *gin.Context) (ListFilter, error) {
	filter := ListFilter{Kind: c.Query("kind"), Status: c.Query("status"), Search: c.Query("search")}
	if filter.Kind != "" && filter.Kind != "note" && filter.Kind != "progress" {
		return ListFilter{}, platformhttp.ValidationError("invalid kind")
	}
	if filter.Status != "" && filter.Status != "draft" && filter.Status != "published" {
		return ListFilter{}, platformhttp.ValidationError("invalid status")
	}
	if raw := c.Query("project_id"); raw != "" {
		id, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || id < 1 {
			return ListFilter{}, platformhttp.ValidationError("invalid project id")
		}
		filter.ProjectID = &id
	}
	return filter, nil
}

func parseID(raw string) (int64, error) {
	id, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || id < 1 {
		return 0, platformhttp.ValidationError("invalid note id")
	}
	return id, nil
}

func writeNoteError(c *gin.Context, err error) {
	if errors.Is(err, sql.ErrNoRows) {
		platformhttp.WriteError(c, platformhttp.NotFound("note not found"))
		return
	}
	platformhttp.WriteError(c, err)
}
