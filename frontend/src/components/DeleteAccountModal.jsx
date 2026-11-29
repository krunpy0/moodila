import { errorMessage } from '../utils/errorFeedback'
import { useState, useRef } from "react";
import { requestAccountDeletion } from "../api/auth";
import { useLanguage } from "../context/LanguageContext";
import { useModalKeyboard } from "../hooks/useModalKeyboard";
import { haptics } from "../utils/haptics";

export default function DeleteAccountModal({ isOpen, onClose }) {
  const { t } = useLanguage();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isPending, setIsPending] = useState(false);
  const modalRef = useRef(null);

  const handleClose = () => {
    haptics.selection();
    setPassword("");
    setError("");
    setSuccessMessage("");
    setIsPending(false);
    onClose();
  };

  useModalKeyboard(handleClose, isOpen, modalRef);

  if (!isOpen) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccessMessage("");

    if (!password) {
      haptics.error();
      setError(t('deleteAccountModal.passwordConfirm'));
      return;
    }

    setIsPending(true);
    try {
      const response = await requestAccountDeletion(password);
      haptics.warning();
      setSuccessMessage(response.message || t('common.success'));
    } catch (err) {
      haptics.error();
      setError(errorMessage(err, t));
    } finally {
      setIsPending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-inverse-surface/56 p-container-margin pt-[max(1rem,calc(env(safe-area-inset-top,0px)+0.5rem))] pb-[max(1rem,calc(env(safe-area-inset-bottom,0px)+0.5rem))] backdrop-blur-sm animate-fade-in"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl lg:rounded-xxl bg-surface-container-lowest p-lg shadow-modal border border-outline-variant/20 space-y-md"
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-sm">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-error-container text-error">
              <span className="material-symbols-outlined text-[22px]">
                warning
              </span>
            </div>
            <div>
              <h2
                id="delete-modal-title"
                className="text-headline-lg-mobile font-semibold text-on-surface"
              >
                {t('deleteAccountModal.title')}
              </h2>
              <p className="text-body-sm text-on-surface-variant">
                {t('profile.dangerZone')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={t('common.close')}
            className="flex h-11 w-11 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {successMessage ? (
          <div className="space-y-md text-center py-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-container text-primary">
              <span className="material-symbols-outlined text-[28px]">
                mark_email_read
              </span>
            </div>
            <p className="text-body-sm text-on-surface-variant">
              {successMessage}
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="mt-md w-full rounded-full bg-primary py-sm text-label-lg font-semibold text-on-primary shadow-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t('common.close')}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-md">
            <div className="rounded-xl bg-error-container/40 p-sm text-body-sm text-on-error-container border border-error/10">
              <p className="font-medium">{t('deleteAccountModal.warning')}</p>
            </div>

            <div>
              <label
                htmlFor="delete-password-input"
                className="block text-label-sm font-medium text-on-surface-variant mb-xs"
              >
                {t('changePassword.oldPassword')}
              </label>
              <div className="relative">
                <input
                  id="delete-password-input"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('deleteAccountModal.passwordConfirm')}
                  required
                  disabled={isPending}
                  className="w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-md py-sm pr-10 text-body-md outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-disabled"
                />
                <button
                  type="button"
                  aria-label={showPassword ? t('common.hidePassword', 'Hide password') : t('common.showPassword', 'Show password')}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-full p-1"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {showPassword ? "visibility_off" : "visibility"}
                  </span>
                </button>
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg bg-error-container p-xs text-body-sm font-medium text-on-error-container"
              >
                {error}
              </p>
            )}

            <div className="flex items-center gap-sm pt-xs">
              <button
                type="button"
                onClick={handleClose}
                disabled={isPending}
                className="flex-1 rounded-full bg-surface-container-highest py-sm text-label-lg font-medium text-on-surface-variant transition-colors hover:bg-surface-container-high disabled:opacity-disabled focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={isPending || !password}
                className="flex-1 rounded-full bg-error py-sm text-label-lg font-semibold text-on-error shadow-subtle transition-opacity hover:opacity-95 disabled:opacity-disabled focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error focus-visible:ring-offset-2"
              >
                {isPending ? t('deleteAccountModal.deleting') : t('deleteAccountModal.confirmBtn')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
