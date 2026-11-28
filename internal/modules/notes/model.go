package notes

import (
	"errors"
	"strings"
	"time"
	"unicode/utf8"
)

type Note struct {
	ID         int64     `json:"id"`
	ProjectID  *int64    `json:"project_id"`
	Kind       string    `json:"kind"`
	Title      string    `json:"title"`
	BodyMD     string    `json:"body_md"`
	NextStep   string    `json:"next_step"`
	Tags       []string  `json:"tags"`
	Status     string    `json:"status"`
	HappenedAt time.Time `json:"happened_at"`
	CreatedAt  time.Time `json:"created_at"`
	UpdatedAt  time.Time `json:"updated_at"`
}

type WriteInput struct {
	ProjectID  *int64    `json:"project_id"`
	Kind       string    `json:"kind"`
	Title      string    `json:"title"`
	BodyMD     string    `json:"body_md"`
	NextStep   string    `json:"next_step"`
	Tags       []string  `json:"tags"`
	Status     string    `json:"status"`
	HappenedAt time.Time `json:"happened_at"`
}

type ListFilter struct {
	Public    bool
	ProjectID *int64
	Kind      string
	Status    string
	Search    string
}

func (i *WriteInput) normalize() {
	i.Kind = strings.TrimSpace(i.Kind)
	i.Title = strings.TrimSpace(i.Title)
	i.BodyMD = strings.TrimSpace(i.BodyMD)
	i.NextStep = strings.TrimSpace(i.NextStep)
	i.Status = strings.TrimSpace(i.Status)
	if i.Status == "" {
		i.Status = "draft"
	}
	if i.HappenedAt.IsZero() {
		i.HappenedAt = time.Now()
	}
	if i.Kind == "note" {
		i.NextStep = ""
	}
	seen := map[string]bool{}
	tags := make([]string, 0, len(i.Tags))
	for _, tag := range i.Tags {
		tag = strings.TrimSpace(tag)
		if tag == "" || seen[tag] {
			continue
		}
		seen[tag] = true
		tags = append(tags, tag)
	}
	i.Tags = tags
}

func (i *WriteInput) Validate() error {
	if i == nil {
		return errors.New("title is required")
	}
	i.normalize()
	if i.Kind != "note" && i.Kind != "progress" {
		return errors.New("invalid kind")
	}
	if i.Kind == "progress" && (i.ProjectID == nil || *i.ProjectID < 1) {
		return errors.New("progress requires a project")
	}
	if i.ProjectID != nil && *i.ProjectID < 1 {
		return errors.New("invalid project_id")
	}
	if i.Title == "" {
		return errors.New("title is required")
	}
	if utf8.RuneCountInString(i.Title) > 200 {
		return errors.New("title must not exceed 200 characters")
	}
	if utf8.RuneCountInString(i.BodyMD) > 20000 || utf8.RuneCountInString(i.NextStep) > 1000 {
		return errors.New("note text is too long")
	}
	if i.Status != "draft" && i.Status != "published" {
		return errors.New("invalid status")
	}
	for _, tag := range i.Tags {
		if utf8.RuneCountInString(tag) > 40 {
			return errors.New("tag must not exceed 40 characters")
		}
	}
	return nil
}
