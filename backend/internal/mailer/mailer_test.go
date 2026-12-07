package mailer

import "testing"

func TestMailer_DevMode(t *testing.T) {
	m := New("", "", true)

	if err := m.SendPasswordResetEmail("user@example.com", "https://moodila.app/reset?token=abc", 30); err != nil {
		t.Errorf("SendPasswordResetEmail in dev mode: %v", err)
	}
	if err := m.SendAccountDeletionEmail("user@example.com", "https://moodila.app/delete?token=abc", 30); err != nil {
		t.Errorf("SendAccountDeletionEmail in dev mode: %v", err)
	}
	if err := m.SendEmailVerificationEmail("user@example.com", "https://moodila.app/verify?token=abc", 24); err != nil {
		t.Errorf("SendEmailVerificationEmail in dev mode: %v", err)
	}
	if err := m.SendAccountDeletedConfirmationEmail("user@example.com"); err != nil {
		t.Errorf("SendAccountDeletedConfirmationEmail in dev mode: %v", err)
	}
}

func TestMailer_MissingAPIKeyInProd(t *testing.T) {
	m := New("", "", false)

	if err := m.SendPasswordResetEmail("user@example.com", "https://moodila.app/reset?token=abc", 30); err == nil {
		t.Error("expected error from SendPasswordResetEmail when APIKey is empty and DevMode is false")
	}
	if err := m.SendAccountDeletionEmail("user@example.com", "https://moodila.app/delete?token=abc", 30); err == nil {
		t.Error("expected error from SendAccountDeletionEmail when APIKey is empty and DevMode is false")
	}
	if err := m.SendEmailVerificationEmail("user@example.com", "https://moodila.app/verify?token=abc", 24); err == nil {
		t.Error("expected error from SendEmailVerificationEmail when APIKey is empty and DevMode is false")
	}
	if err := m.SendAccountDeletedConfirmationEmail("user@example.com"); err == nil {
		t.Error("expected error from SendAccountDeletedConfirmationEmail when APIKey is empty and DevMode is false")
	}
}
