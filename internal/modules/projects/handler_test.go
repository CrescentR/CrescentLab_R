package projects

import (
	"bytes"
	"context"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/textproto"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestDraftProjectPageIsHiddenAndUpdateDoesNotUnpublish(t *testing.T) {
	gin.SetMode(gin.TestMode)
	repo := openProjectRepo(t)
	repo.SetPagesRoot(t.TempDir())
	project, err := repo.Create(context.Background(), CreateInput{Name: "页面项目", Slug: "page-project", Phase: "live"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := repo.CreateArtifact(context.Background(), project.ID, "第一版", "index.html", strings.NewReader("<h1>hidden</h1>")); err != nil {
		t.Fatal(err)
	}
	artifacts, err := repo.ListArtifacts(context.Background(), project.ID)
	if err != nil || len(artifacts) != 1 {
		t.Fatal(err, artifacts)
	}
	if _, err := repo.PublishArtifact(context.Background(), project.ID, artifacts[0].ID); err != nil {
		t.Fatal(err)
	}

	router := gin.New()
	NewHandler(repo, nil).RegisterArtifactRoutes(router.Group("/api"))
	NewHandler(repo, nil).RegisterAdminRoutes(router.Group("/api/admin"))
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/p/page-project/index.html", nil))
	if rec.Code != http.StatusNotFound {
		t.Fatalf("draft page = %d %s", rec.Code, rec.Body.String())
	}

	if _, err := repo.Publish(context.Background(), project.ID); err != nil {
		t.Fatal(err)
	}
	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/p/page-project/index.html", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "hidden") {
		t.Fatalf("published page = %d %s", rec.Code, rec.Body.String())
	}

	body := bytes.NewBufferString(`{"name":"页面项目","slug":"page-project","phase":"live","status":"draft"}`)
	req := httptest.NewRequest(http.MethodPost, "/api/admin/projects/1", body)
	req.Header.Set("Content-Type", "application/json")
	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"status":"published"`) {
		t.Fatalf("update with status = %d %s", rec.Code, rec.Body.String())
	}
}

func TestUploadInternalErrorDoesNotEchoDetails(t *testing.T) {
	gin.SetMode(gin.TestMode)
	repo := openProjectRepo(t)
	repo.SetPagesRoot(t.TempDir())
	if _, err := repo.Create(context.Background(), CreateInput{Name: "上传", Slug: "upload", Phase: "research"}); err != nil {
		t.Fatal(err)
	}
	previous := maxArtifactUploadSize
	maxArtifactUploadSize = 8
	t.Cleanup(func() { maxArtifactUploadSize = previous })

	router := gin.New()
	NewHandler(repo, nil).RegisterAdminRoutes(router.Group("/api/admin"))
	body := &bytes.Buffer{}
	writer := multipart.NewWriter(body)
	header := textproto.MIMEHeader{}
	header.Set("Content-Disposition", `form-data; name="file"; filename="index.html"`)
	header.Set("Content-Type", "text/html")
	part, err := writer.CreatePart(header)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := part.Write([]byte("<h1>too big for the test limit</h1>")); err != nil {
		t.Fatal(err)
	}
	writer.Close()
	req := httptest.NewRequest(http.MethodPost, "/api/admin/projects/1/artifacts", body)
	req.Header.Set("Content-Type", writer.FormDataContentType())
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest || strings.Contains(rec.Body.String(), "sql") || strings.Contains(rec.Body.String(), repo.pagesRoot) {
		t.Fatalf("upload error = %d %s", rec.Code, rec.Body.String())
	}
}

func TestDatabaseErrorStaysInternal(t *testing.T) {
	gin.SetMode(gin.TestMode)
	repo := openProjectRepo(t)
	if err := repo.db.Close(); err != nil {
		t.Fatal(err)
	}
	router := gin.New()
	NewHandler(repo, nil).RegisterPublicRoutes(router.Group("/api"))
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/projects", nil))
	if rec.Code != http.StatusInternalServerError || !strings.Contains(rec.Body.String(), "服务暂时不可用") || strings.Contains(rec.Body.String(), "closed") {
		t.Fatalf("database error = %d %s", rec.Code, rec.Body.String())
	}
}
