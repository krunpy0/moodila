package storage

import (
	"net/http"
	"net/url"
	"strings"
	"testing"
	"time"
)

func TestCreateUploadForCustomS3Endpoint(t *testing.T) {
	s := S3{
		Endpoint:        "https://s3.example.test",
		Region:          "us-east-1",
		Bucket:          "photos",
		AccessKeyID:     "access-key",
		SecretAccessKey: "secret-key",
		PublicBaseURL:   "https://cdn.example.test/entries",
		Now:             func() time.Time { return time.Date(2026, 7, 23, 12, 0, 0, 0, time.UTC) },
	}

	u, err := s.CreateUpload(t.Context(), "user-1", "day photo.png", "image/png")
	if err != nil {
		t.Fatalf("CreateUpload() error = %v", err)
	}
	parsed, err := url.Parse(u.UploadURL)
	if err != nil {
		t.Fatalf("parse upload URL: %v", err)
	}
	if parsed.Host != "s3.example.test" || !strings.HasPrefix(parsed.EscapedPath(), "/photos/user-1/2026/07/") {
		t.Fatalf("unexpected S3 upload URL: %s", u.UploadURL)
	}
	if got := parsed.Query().Get("X-Amz-SignedHeaders"); got != "content-type;host" {
		t.Errorf("signed headers = %q, want content-type;host", got)
	}
	if parsed.Query().Get("X-Amz-Signature") == "" {
		t.Error("upload URL has no signature")
	}
	if !strings.HasPrefix(u.PhotoURL, "https://cdn.example.test/entries/user-1/2026/07/") || !strings.HasSuffix(u.PhotoURL, ".png") {
		t.Errorf("unexpected public photo URL: %s", u.PhotoURL)
	}
}

func TestPrepareUploadPrivateS3(t *testing.T) {
	s := S3{
		IsPrivate:       true,
		Endpoint:        "https://s3.eu-central-003.backblazeb2.com",
		Bucket:          "moodila-uploads",
		AccessKeyID:     "access-key",
		SecretAccessKey: "secret-key",
		Now:             func() time.Time { return time.Date(2026, 8, 7, 10, 0, 0, 0, time.UTC) },
	}

	prep, err := s.PrepareUpload("user-1", "photo.png", "image/png")
	if err != nil {
		t.Fatalf("PrepareUpload() error = %v", err)
	}

	if !strings.Contains(prep.PhotoURL, "X-Amz-Signature=") {
		t.Errorf("expected PhotoURL in private S3 mode to contain GET presigned signature, got %q", prep.PhotoURL)
	}
}

func TestCreateUploadRejectsUnsupportedType(t *testing.T) {
	s := S3{Bucket: "photos", AccessKeyID: "key", SecretAccessKey: "secret"}
	_, err := s.CreateUpload(t.Context(), "user-1", "file.pdf", "application/pdf")
	if err == nil || err.Error() != "unsupported image type" {
		t.Fatalf("CreateUpload() error = %v, want unsupported image type", err)
	}
}

func TestStrictExtractKey(t *testing.T) {
	s := S3{}

	t.Run("Valid Relative Key", func(t *testing.T) {
		key, err := s.ExtractKey("user-123/2026/08/abc.jpg")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if key != "user-123/2026/08/abc.jpg" {
			t.Errorf("got key %q, want %q", key, "user-123/2026/08/abc.jpg")
		}
	})

	t.Run("Rejects Full HTTPS URL", func(t *testing.T) {
		_, err := s.ExtractKey("https://moodila-uploads.s3.eu-central-003.backblazeb2.com/user-123/2026/08/abc.jpg")
		if err == nil {
			t.Fatal("expected error for full HTTP URL, got nil")
		}
	})

	t.Run("Rejects Legacy Storage Prefix", func(t *testing.T) {
		_, err := s.ExtractKey("storage/v1/object/public/entry-photos/user-123/2026/08/abc.jpg")
		if err == nil {
			t.Fatal("expected error for legacy path prefix, got nil")
		}
	})
}

func TestCleanOwnedURL(t *testing.T) {
	s := S3{
		PublicBaseURL: "https://moodila-uploads.s3.eu-central-003.backblazeb2.com",
		Bucket:        "moodila-uploads",
	}

	t.Run("Relative Key Preserved", func(t *testing.T) {
		in := "user-123/2026/08/abc.jpg"
		res := s.CleanOwnedURL(in, "user-123")
		if res == nil || *res != "user-123/2026/08/abc.jpg" {
			t.Errorf("got %v, want %q", res, "user-123/2026/08/abc.jpg")
		}
	})

	t.Run("Current Public Base URL Cleaned To Relative Key", func(t *testing.T) {
		in := "https://moodila-uploads.s3.eu-central-003.backblazeb2.com/user-123/2026/08/abc.jpg?X-Amz-Signature=123"
		res := s.CleanOwnedURL(in, "user-123")
		if res == nil || *res != "user-123/2026/08/abc.jpg" {
			t.Errorf("got %v, want %q", res, "user-123/2026/08/abc.jpg")
		}
	})

	t.Run("Rejects Legacy Supabase URL", func(t *testing.T) {
		in := "https://amnpytvtzvcgyqmsmrvp.supabase.co/storage/v1/object/public/entry-photos/user-123/2026/08/abc.jpg"
		res := s.CleanOwnedURL(in, "user-123")
		if res != nil {
			t.Errorf("expected nil for legacy Supabase URL on write, got %q", *res)
		}
	})
}

func TestResolveAccessURL(t *testing.T) {
	sPublic := S3{
		IsPrivate:     false,
		PublicBaseURL: "https://moodila-uploads.s3.eu-central-003.backblazeb2.com",
	}

	sPrivate := S3{
		IsPrivate:       true,
		Endpoint:        "https://s3.eu-central-003.backblazeb2.com",
		Bucket:          "moodila-uploads",
		AccessKeyID:     "access-key",
		SecretAccessKey: "secret-key",
	}

	key := "user-1/2026/08/photo.jpg"

	t.Run("Public Mode Builds Full URL From Relative Key", func(t *testing.T) {
		res := sPublic.ResolveAccessURL(&key, "user-1")
		want := "https://moodila-uploads.s3.eu-central-003.backblazeb2.com/user-1/2026/08/photo.jpg"
		if res == nil || *res != want {
			t.Errorf("got %v, want %q", res, want)
		}
	})

	t.Run("Private Mode Generates Presigned GET From Relative Key", func(t *testing.T) {
		res := sPrivate.ResolveAccessURL(&key, "user-1")
		if res == nil {
			t.Fatal("got nil resolved URL")
		}
		if !strings.Contains(*res, "X-Amz-Signature=") {
			t.Errorf("expected presigned URL with signature, got %q", *res)
		}
		if !strings.Contains(*res, "user-1/2026/08/photo.jpg") {
			t.Errorf("expected URL to contain object key, got %q", *res)
		}
	})

	t.Run("Nil or Empty Input", func(t *testing.T) {
		if res := sPublic.ResolveAccessURL(nil, "user-1"); res != nil {
			t.Errorf("expected nil for nil input, got %v", res)
		}
		emptyStr := ""
		if res := sPublic.ResolveAccessURL(&emptyStr, "user-1"); res != nil {
			t.Errorf("expected nil for empty input, got %v", res)
		}
	})
}

func TestMediaReferencesRequireRecordOwner(t *testing.T) {
	s := S3{
		IsPrivate: true, Endpoint: "https://s3.example.test", Bucket: "photos",
		AccessKeyID: "test-key", SecretAccessKey: "test-secret",
	}
	const ownerID = "user-1"
	for _, key := range []string{
		"user-10/2026/08/photo.jpg",
		"user-2/audio/2026/08/note.ogg",
		"user-1/2026/08/../photo.jpg",
		"user-1/2026/08/%252E/photo.jpg",
	} {
		if got := s.CleanOwnedURL(key, ownerID); got != nil {
			t.Errorf("stored invalid media reference %q", key)
		}
		if got := s.CleanAvatarURL(key, ownerID); got != nil {
			t.Errorf("stored invalid avatar reference %q", key)
		}
		if got := s.ResolveAccessURL(&key, ownerID); got != nil {
			t.Errorf("resolved invalid stored media reference %q", key)
		}
		if got := s.ResolveAvatarURL(&key, ownerID); got != nil {
			t.Errorf("resolved invalid stored avatar reference %q", key)
		}
	}

	upload, err := s.PrepareAudioUpload(ownerID, "note.ogg", "audio/ogg")
	if err != nil {
		t.Fatal(err)
	}
	if key := s.CleanOwnedURL(upload.PhotoURL, ownerID); key == nil || *key != upload.ObjectKey {
		t.Fatal("could not normalize the owner's audio upload URL")
	}
	storedAvatar := "avatars/avatar1.jpg"
	const avatarPath = "/avatars/avatar1.jpg"
	if got := s.CleanAvatarURL(avatarPath, ownerID); got == nil || *got != avatarPath {
		t.Fatal("could not select the built-in avatar")
	}
	if got := s.ResolveAvatarURL(&storedAvatar, ownerID); got == nil || *got != avatarPath {
		t.Fatal("could not resolve the existing built-in avatar")
	}
	if got := s.ResolveAccessURL(&storedAvatar, ownerID); got != nil {
		t.Fatal("accepted a built-in avatar as an entry attachment")
	}
}

func TestS3_CustomClientAndTimeout(t *testing.T) {
	sDefault := S3{}
	client := sDefault.getHTTPClient()
	if client == nil {
		t.Fatal("expected non-nil default HTTP client")
	}
	if client.Timeout != 30*time.Second {
		t.Errorf("expected default timeout 30s, got %v", client.Timeout)
	}

	customClient := &http.Client{Timeout: 5 * time.Second}
	sCustom := S3{HTTPClient: customClient}
	if sCustom.getHTTPClient() != customClient {
		t.Errorf("expected custom HTTP client to be used")
	}
}

func TestPrepareAudioUploadContentTypeValidation(t *testing.T) {
	s := S3{
		Bucket:          "audio",
		AccessKeyID:     "key",
		SecretAccessKey: "secret",
		PublicBaseURL:   "https://cdn.example.test",
	}

	t.Run("Rejects non-audio content type even with audio extension", func(t *testing.T) {
		for _, ct := range []string{"text/html", "image/svg+xml", "application/javascript"} {
			if _, err := s.PrepareAudioUpload("user-1", "x.mp3", ct); err == nil || err.Error() != "unsupported audio type" {
				t.Errorf("PrepareAudioUpload(x.mp3, %q) err = %v, want unsupported audio type", ct, err)
			}
		}
	})

	t.Run("Accepts audio/webm with codecs parameter", func(t *testing.T) {
		prep, err := s.PrepareAudioUpload("user-1", "voice.webm", "audio/webm;codecs=opus")
		if err != nil {
			t.Fatalf("PrepareAudioUpload() error = %v", err)
		}
		if prep.ContentType != "audio/webm" {
			t.Errorf("ContentType = %q, want audio/webm", prep.ContentType)
		}
		if !strings.HasSuffix(prep.ObjectKey, ".webm") {
			t.Errorf("ObjectKey = %q, want .webm suffix", prep.ObjectKey)
		}
	})

	t.Run("Maps octet-stream fallback to canonical audio MIME type", func(t *testing.T) {
		prep, err := s.PrepareAudioUpload("user-1", "voice.mp3", "application/octet-stream")
		if err != nil {
			t.Fatalf("PrepareAudioUpload() error = %v", err)
		}
		if prep.ContentType != "audio/mpeg" {
			t.Errorf("ContentType = %q, want audio/mpeg", prep.ContentType)
		}
	})
}

