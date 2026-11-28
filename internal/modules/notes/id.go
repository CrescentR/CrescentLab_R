package notes

import "github.com/google/uuid"

func newPublicID() string {
	return uuid.NewString()
}
