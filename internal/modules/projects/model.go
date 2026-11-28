package projects

import (
	"errors"
	"fmt"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"
)

var slugPattern = regexp.MustCompile(`^[a-z0-9-]+$`)

const (
	statusDraft     = "draft"
	statusPublished = "published"
)

type LatestProgress struct {
	ID         int64     `json:"id"`
	Title      string    `json:"title"`
	NextStep   string    `json:"next_step"`
	HappenedAt time.Time `json:"happened_at"`
}

type Project struct {
	ID             int64           `json:"id"`
	Name           string          `json:"name"`
	Slug           string          `json:"slug"`
	Tagline        string          `json:"tagline"`
	Phase          string          `json:"phase"`
	Goal           string          `json:"goal"`
	Boundary       string          `json:"boundary"`
	ClosureKind    string          `json:"closure_kind"`
	ClosureReason  string          `json:"closure_reason"`
	RepoURL        string          `json:"repo_url"`
	DemoURL        string          `json:"demo_url"`
	Status         string          `json:"status"`
	HasPage        bool            `json:"has_page"`
	LatestProgress *LatestProgress `json:"latest_progress"`
	PublishedAt    *time.Time      `json:"published_at"`
	CreatedAt      time.Time       `json:"created_at"`
	UpdatedAt      time.Time       `json:"updated_at"`
}

type LinkedArticle struct {
	ID     int64     `json:"id"`
	Title  string    `json:"title"`
	Slug   string    `json:"slug"`
	Status string    `json:"status"`
	Date   time.Time `json:"date"`
}

type CreateInput struct {
	Name  string `json:"name"`
	Slug  string `json:"slug"`
	Phase string `json:"phase"`
}

type UpdateInput struct {
	Name          string `json:"name"`
	Slug          string `json:"slug"`
	Tagline       string `json:"tagline"`
	Phase         string `json:"phase"`
	Goal          string `json:"goal"`
	Boundary      string `json:"boundary"`
	ClosureKind   string `json:"closure_kind"`
	ClosureReason string `json:"closure_reason"`
	RepoURL       string `json:"repo_url"`
	DemoURL       string `json:"demo_url"`
}

func (i *CreateInput) Validate() error {
	if i == nil {
		return errors.New("name is required")
	}
	i.Name = strings.TrimSpace(i.Name)
	i.Slug = strings.TrimSpace(i.Slug)
	i.Phase = strings.TrimSpace(i.Phase)
	if err := validateNameAndSlug(i.Name, i.Slug); err != nil {
		return err
	}
	switch i.Phase {
	case "research", "building", "live", "waning":
		return nil
	default:
		return errors.New("invalid phase")
	}
}

func (i *UpdateInput) Validate(published bool) error {
	if i == nil {
		return errors.New("name is required")
	}
	i.Name = strings.TrimSpace(i.Name)
	i.Slug = strings.TrimSpace(i.Slug)
	i.Tagline = strings.TrimSpace(i.Tagline)
	i.Phase = strings.TrimSpace(i.Phase)
	i.Goal = strings.TrimSpace(i.Goal)
	i.Boundary = strings.TrimSpace(i.Boundary)
	i.ClosureKind = strings.TrimSpace(i.ClosureKind)
	i.ClosureReason = strings.TrimSpace(i.ClosureReason)
	i.RepoURL = strings.TrimSpace(i.RepoURL)
	i.DemoURL = strings.TrimSpace(i.DemoURL)
	if err := validateNameAndSlug(i.Name, i.Slug); err != nil {
		return err
	}
	switch i.Phase {
	case "", "research", "building", "live", "waning":
	default:
		return errors.New("invalid phase")
	}
	if published && i.Phase == "" {
		return errors.New("公开项目必须填写月相阶段")
	}
	if i.ClosureKind != "" && i.ClosureKind != "archived" && i.ClosureKind != "abandoned" {
		return errors.New("invalid closure_kind")
	}
	if i.Phase == "waning" && (i.ClosureKind == "" || i.ClosureReason == "") {
		return errors.New("waning projects require closure_kind and closure_reason")
	}
	if i.Phase != "waning" && (i.ClosureKind != "" || i.ClosureReason != "") {
		return errors.New("closure fields require waning phase")
	}
	for _, value := range []string{i.Tagline, i.Goal, i.Boundary, i.ClosureReason} {
		if utf8.RuneCountInString(value) > 1000 {
			return errors.New("project text must not exceed 1000 characters")
		}
	}
	if i.RepoURL != "" {
		if err := validateURL(i.RepoURL); err != nil {
			return fmt.Errorf("repo_url: %w", err)
		}
	}
	if i.DemoURL != "" {
		if err := validateURL(i.DemoURL); err != nil {
			return fmt.Errorf("demo_url: %w", err)
		}
	}
	return nil
}

func (p Project) readyToPublish() error {
	input := UpdateInput{
		Name: p.Name, Slug: p.Slug, Tagline: p.Tagline, Phase: p.Phase,
		Goal: p.Goal, Boundary: p.Boundary, ClosureKind: p.ClosureKind, ClosureReason: p.ClosureReason,
		RepoURL: p.RepoURL, DemoURL: p.DemoURL,
	}
	return input.Validate(true)
}

func validateNameAndSlug(name, slug string) error {
	if name == "" {
		return errors.New("name is required")
	}
	if utf8.RuneCountInString(name) > 100 {
		return errors.New("name must not exceed 100 characters")
	}
	if slug == "" {
		return errors.New("slug is required")
	}
	if !slugPattern.MatchString(slug) {
		return errors.New("slug must contain only lowercase letters, numbers, and hyphens")
	}
	return nil
}

func validateURL(raw string) error {
	parsedURL, err := url.ParseRequestURI(raw)
	isAbsoluteHTTP := err == nil && parsedURL.Host != "" && (parsedURL.Scheme == "http" || parsedURL.Scheme == "https")
	isRootRelative := err == nil && parsedURL.Host == "" && parsedURL.Scheme == "" && strings.HasPrefix(parsedURL.Path, "/")
	if !isAbsoluteHTTP && !isRootRelative {
		return errors.New("must be an HTTP, HTTPS, or root-relative URL")
	}
	return nil
}
