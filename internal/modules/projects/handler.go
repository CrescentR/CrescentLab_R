package projects

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strconv"

	"github.com/gin-gonic/gin"

	notesmodule "CrescentLab_R/internal/modules/notes"
	platformhttp "CrescentLab_R/internal/platform/http"
)

type Handler struct {
	repo  *Repository
	notes *notesmodule.Repository
}

func NewHandler(repo *Repository, notes *notesmodule.Repository) *Handler {
	return &Handler{repo: repo, notes: notes}
}

func (h *Handler) RegisterAdminRoutes(group *gin.RouterGroup) {
	group.GET("/projects", h.adminList)
	group.POST("/projects", h.create)
	group.GET("/projects/:id", h.adminDetail)
	group.POST("/projects/:id", h.update)
	group.POST("/projects/:id/publish", h.publish)
	group.POST("/projects/:id/unpublish", h.unpublish)
	group.POST("/projects/:id/delete", h.delete)
	group.GET("/projects/:id/process", h.process)
	group.GET("/projects/:id/artifacts", h.listArtifacts)
	group.POST("/projects/:id/artifacts", h.uploadArtifact)
	group.POST("/projects/:id/artifacts/unpublish", h.unpublishArtifact)
	group.POST("/projects/:id/artifacts/:artifactId/publish", h.publishArtifact)
	group.POST("/projects/:id/artifacts/:artifactId/delete", h.deleteArtifact)
}

func (h *Handler) RegisterArtifactRoutes(group *gin.RouterGroup) {
	group.GET("/project-artifacts/:publicID/*path", h.serveArtifact)
	group.GET("/p/:slug", h.serveProjectPage)
	group.GET("/p/:slug/*path", h.serveProjectPage)
}

func (h *Handler) RegisterPublicRoutes(group *gin.RouterGroup) {
	group.GET("/projects", h.publicList)
	group.GET("/projects/:slug", h.publicDetail)
}

func (h *Handler) publicList(c *gin.Context) {
	h.writeList(c, true)
}

func (h *Handler) adminList(c *gin.Context) {
	h.writeList(c, false)
}

func (h *Handler) writeList(c *gin.Context, public bool) {
	items, err := h.repo.List(c.Request.Context(), public)
	if err != nil {
		platformhttp.WriteError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": items, "total": len(items)})
}

func (h *Handler) publicDetail(c *gin.Context) {
	project, err := h.repo.GetPublishedBySlug(c.Request.Context(), c.Param("slug"))
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			platformhttp.WriteError(c, platformhttp.NotFound("project not found"))
			return
		}
		platformhttp.WriteError(c, err)
		return
	}
	c.JSON(http.StatusOK, project)
}

func (h *Handler) adminDetail(c *gin.Context) {
	project, err := h.load(c)
	if err != nil {
		return
	}
	c.JSON(http.StatusOK, project)
}

func (h *Handler) create(c *gin.Context) {
	var input CreateInput
	if err := json.NewDecoder(c.Request.Body).Decode(&input); err != nil {
		platformhttp.WriteError(c, platformhttp.ValidationError("invalid request body"))
		return
	}
	if err := input.Validate(); err != nil {
		platformhttp.WriteError(c, platformhttp.ValidationError(err.Error()))
		return
	}
	project, err := h.repo.Create(c.Request.Context(), input)
	if err != nil {
		writeProjectError(c, err)
		return
	}
	c.JSON(http.StatusCreated, project)
}

func (h *Handler) update(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	var input UpdateInput
	if err := json.NewDecoder(c.Request.Body).Decode(&input); err != nil {
		platformhttp.WriteError(c, platformhttp.ValidationError("invalid request body"))
		return
	}
	current, err := h.repo.GetByID(c.Request.Context(), id)
	if err != nil {
		writeProjectError(c, err)
		return
	}
	if err := input.Validate(current.Status == statusPublished); err != nil {
		platformhttp.WriteError(c, platformhttp.ValidationError(err.Error()))
		return
	}
	project, err := h.repo.Update(c.Request.Context(), id, input)
	if err != nil {
		writeProjectError(c, err)
		return
	}
	c.JSON(http.StatusOK, project)
}

func (h *Handler) publish(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	current, err := h.repo.GetByID(c.Request.Context(), id)
	if err != nil {
		writeProjectError(c, err)
		return
	}
	if err := current.readyToPublish(); err != nil {
		platformhttp.WriteError(c, platformhttp.ValidationError(err.Error()))
		return
	}
	project, err := h.repo.Publish(c.Request.Context(), id)
	if err != nil {
		writeProjectError(c, err)
		return
	}
	c.JSON(http.StatusOK, project)
}

func (h *Handler) unpublish(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	project, err := h.repo.Unpublish(c.Request.Context(), id)
	if err != nil {
		writeProjectError(c, err)
		return
	}
	c.JSON(http.StatusOK, project)
}

func (h *Handler) delete(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	if err := h.repo.SoftDelete(c.Request.Context(), id); err != nil {
		writeProjectError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *Handler) process(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	if _, err := h.repo.GetByID(c.Request.Context(), id); err != nil {
		writeProjectError(c, err)
		return
	}
	items, err := h.notes.List(c.Request.Context(), notesmodule.ListFilter{ProjectID: &id})
	if err != nil {
		platformhttp.WriteError(c, err)
		return
	}
	articles, err := h.repo.LinkedArticles(c.Request.Context(), id)
	if err != nil {
		platformhttp.WriteError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"notes": items, "articles": articles})
}

func (h *Handler) listArtifacts(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	items, err := h.repo.ListArtifacts(c.Request.Context(), id)
	if err != nil {
		platformhttp.WriteError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": items})
}

func (h *Handler) uploadArtifact(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxArtifactUploadSize+(1<<20))
	fileHeader, err := c.FormFile("file")
	if err != nil {
		var maxBytes *http.MaxBytesError
		if errors.As(err, &maxBytes) {
			platformhttp.WriteErrorCode(c, platformhttp.CodePayloadTooLarge, http.StatusRequestEntityTooLarge, "artifact exceeds the upload limit")
			return
		}
		platformhttp.WriteError(c, platformhttp.ValidationError("artifact file is required"))
		return
	}
	file, err := fileHeader.Open()
	if err != nil {
		platformhttp.WriteError(c, err)
		return
	}
	defer file.Close()
	artifact, err := h.repo.CreateArtifact(c.Request.Context(), id, c.PostForm("label"), fileHeader.Filename, file)
	if err != nil {
		writeArtifactError(c, err)
		return
	}
	c.JSON(http.StatusCreated, artifact)
}

func (h *Handler) publishArtifact(c *gin.Context) {
	projectID, ok := pathID(c)
	if !ok {
		return
	}
	artifactID, err := strconv.ParseInt(c.Param("artifactId"), 10, 64)
	if err != nil || artifactID < 1 {
		platformhttp.WriteError(c, platformhttp.ValidationError("invalid artifact id"))
		return
	}
	artifact, err := h.repo.PublishArtifact(c.Request.Context(), projectID, artifactID)
	if err != nil {
		writeArtifactError(c, err)
		return
	}
	c.JSON(http.StatusOK, artifact)
}

func (h *Handler) unpublishArtifact(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	if err := h.repo.UnpublishArtifact(c.Request.Context(), id); err != nil {
		writeArtifactError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *Handler) deleteArtifact(c *gin.Context) {
	projectID, ok := pathID(c)
	if !ok {
		return
	}
	artifactID, err := strconv.ParseInt(c.Param("artifactId"), 10, 64)
	if err != nil || artifactID < 1 {
		platformhttp.WriteError(c, platformhttp.ValidationError("invalid artifact id"))
		return
	}
	if err := h.repo.DeleteArtifact(c.Request.Context(), projectID, artifactID); err != nil {
		writeArtifactError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *Handler) serveArtifact(c *gin.Context) {
	path, err := h.repo.ArtifactFile(c.Request.Context(), c.Param("publicID"), c.Param("path"))
	if err != nil {
		writePageError(c, err)
		return
	}
	c.Header("X-Robots-Tag", "noindex, nofollow")
	h.writeArtifactFile(c, path)
}

func (h *Handler) serveProjectPage(c *gin.Context) {
	path, err := h.repo.PublishedArtifactFile(c.Request.Context(), c.Param("slug"), c.Param("path"))
	if err != nil {
		writePageError(c, err)
		return
	}
	h.writeArtifactFile(c, path)
}

func (h *Handler) writeArtifactFile(c *gin.Context, path string) {
	c.Header("Content-Security-Policy", "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https:; frame-ancestors 'self'; object-src 'none'; base-uri 'self'")
	c.Header("X-Content-Type-Options", "nosniff")
	c.Header("Referrer-Policy", "strict-origin-when-cross-origin")
	c.Header("Cross-Origin-Resource-Policy", "same-site")
	file, err := os.Open(path)
	if err != nil {
		writePageError(c, err)
		return
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		writePageError(c, err)
		return
	}
	c.Header("Content-Type", artifactContentType(path))
	http.ServeContent(c.Writer, c.Request, filepath.Base(path), info.ModTime(), file)
}

func (h *Handler) load(c *gin.Context) (Project, error) {
	id, ok := pathID(c)
	if !ok {
		return Project{}, errors.New("invalid id")
	}
	project, err := h.repo.GetByID(c.Request.Context(), id)
	if err != nil {
		writeProjectError(c, err)
		return Project{}, err
	}
	return project, nil
}

func pathID(c *gin.Context) (int64, bool) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id < 1 {
		platformhttp.WriteError(c, platformhttp.ValidationError("invalid project id"))
		return 0, false
	}
	return id, true
}

func writeProjectError(c *gin.Context, err error) {
	if errors.Is(err, sql.ErrNoRows) {
		platformhttp.WriteError(c, platformhttp.NotFound("project not found"))
		return
	}
	if errors.Is(err, ErrProjectSlugConflict) {
		platformhttp.WriteError(c, platformhttp.Conflict("slug already exists"))
		return
	}
	platformhttp.WriteError(c, err)
}

func writePageError(c *gin.Context, err error) {
	if errors.Is(err, sql.ErrNoRows) || errors.Is(err, os.ErrNotExist) || err.Error() == "invalid artifact path" {
		platformhttp.WriteError(c, platformhttp.NotFound("page not found"))
		return
	}
	platformhttp.WriteError(c, err)
}

func writeArtifactError(c *gin.Context, err error) {
	var invalid inputError
	if errors.As(err, &invalid) {
		platformhttp.WriteError(c, platformhttp.ValidationError(err.Error()))
		return
	}
	if errors.Is(err, sql.ErrNoRows) {
		platformhttp.WriteError(c, platformhttp.NotFound("artifact not found"))
		return
	}
	if errors.Is(err, ErrPublishedArtifact) {
		platformhttp.WriteError(c, platformhttp.Conflict("published page version cannot be deleted"))
		return
	}
	platformhttp.WriteError(c, err)
}
