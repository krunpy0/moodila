import { api, setCSRFToken } from './client'
import { clearSessionArtifacts } from '../utils/sessionCleanup'

export const register = (data) =>
  api('/auth/register', { method: 'POST', body: JSON.stringify(data) })

export const login = (data) =>
  api('/auth/login', { method: 'POST', body: JSON.stringify(data) })

export const getSession = () => api('/auth/session')

export const logout = async (queryClient) => {
  try {
    return await api('/auth/logout', { method: 'POST' })
  } catch {
    return null
  } finally {
    await clearSessionArtifacts({
      queryClient,
      clearAllQueries: true,
      clearDrafts: true,
      clearOffline: true,
    })
    setCSRFToken('')
  }
}

export const forgotPassword = (email) =>
  api('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) })

export const resetPassword = (token, newPassword) =>
  api('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, new_password: newPassword }) })

export const changePassword = (oldPassword, newPassword) =>
  api('/auth/password', { method: 'PATCH', body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }) })

export const requestAccountDeletion = (password) =>
  api('/auth/account/delete-request', { method: 'POST', body: JSON.stringify({ password }) })

export const confirmAccountDeletion = (token) =>
  api('/auth/account/delete-confirm', { method: 'POST', body: JSON.stringify({ token }) })

export const verifyEmail = (token) =>
  api('/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) })

export const resendVerification = () =>
  api('/auth/resend-verification', { method: 'POST' })



