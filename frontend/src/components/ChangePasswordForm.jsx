import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { changePassword } from '../api/auth'
import PasswordFieldsForm from './PasswordFieldsForm'
import { useLanguage } from '../context/LanguageContext'
import { errorMessage } from '../utils/errorFeedback'

export default function ChangePasswordForm() {
  const { t } = useLanguage()
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [oldPasswordError, setOldPasswordError] = useState('')
  const [generalError, setGeneralError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  const mutation = useMutation({
    meta: { suppressToast: true },
    mutationFn: () => changePassword(oldPassword, newPassword),
    onSuccess: () => {
      setOldPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setOldPasswordError('')
      setGeneralError('')
      setSuccessMessage(t('changePassword.success'))
    },
    onError: (err) => {
      setSuccessMessage('')
      const message = errorMessage(err, t)
      if (message === t('errors.currentPassword')) {
        setOldPasswordError(t('errors.currentPassword'))
        setGeneralError(message)
      } else {
        setOldPasswordError('')
        setGeneralError(message)
      }
    },
  })

  const submit = (e) => {
    e.preventDefault()
    setOldPasswordError('')
    setGeneralError('')
    setSuccessMessage('')

    if (newPassword.length < 8) {
      setGeneralError(t('changePassword.tooShort'))
      return
    }
    if (newPassword !== confirmPassword) {
      setGeneralError(t('changePassword.mismatch'))
      return
    }

    mutation.mutate()
  }

  return (
    <form onSubmit={submit} className="mt-xs flex flex-col gap-md pt-xs">
      {successMessage && (
        <div
          className="p-sm rounded-lg bg-primary-container/40 text-on-primary-container text-body-sm font-body-sm text-center flex items-center justify-center gap-xs"
          role="status"
        >
          <span className="material-symbols-outlined text-[18px]">check_circle</span>
          {successMessage}
        </div>
      )}

      <PasswordFieldsForm
        showOldPassword={true}
        oldPassword={oldPassword}
        setOldPassword={(val) => {
          setOldPassword(val)
          if (oldPasswordError) setOldPasswordError('')
        }}
        oldPasswordError={oldPasswordError}
        newPassword={newPassword}
        setNewPassword={setNewPassword}
        confirmPassword={confirmPassword}
        setConfirmPassword={setConfirmPassword}
        oldPasswordLabel={t('changePassword.oldPassword')}
        newPasswordLabel={t('changePassword.newPassword')}
        confirmPasswordLabel={t('changePassword.confirmPassword')}
      />

      {generalError && (
        <p
          className="px-sm py-xs rounded-md bg-error-container text-on-error-container text-body-sm font-body-sm"
          role="alert"
        >
          {generalError}
        </p>
      )}

      <button
        type="submit"
        disabled={mutation.isPending}
        className="mt-xs h-12 rounded-full bg-primary text-on-primary text-label-lg font-semibold shadow-subtle disabled:opacity-disabled transition-transform duration-fast active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        {mutation.isPending ? t('changePassword.updating') : t('changePassword.submit')}
      </button>
    </form>
  )
}
