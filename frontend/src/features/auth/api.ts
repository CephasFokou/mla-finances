import { apiClient } from '../../lib/apiClient'
import type {
  ActivateAccountInput,
  AuthResponse,
  ForgotPasswordInput,
  LoginCodeInput,
  LoginCodeVerifyInput,
  LoginInput,
  LoginOptions,
  ResetPasswordInput,
} from './types'

export const authApi = {
  login: (input: LoginInput) => apiClient.post<AuthResponse>('/auth/login', input),
  loginOptions: () => apiClient.get<LoginOptions>('/auth/login-options'),
  requestLoginCode: (input: LoginCodeInput) => apiClient.post<void>('/auth/login-code', input),
  verifyLoginCode: (input: LoginCodeVerifyInput) =>
    apiClient.post<AuthResponse>('/auth/login-code/verify', input),
  activate: (input: ActivateAccountInput) => apiClient.post<AuthResponse>('/auth/activate', input),
  forgotPassword: (input: ForgotPasswordInput) => apiClient.post<void>('/auth/forgot-password', input),
  resetPassword: (input: ResetPasswordInput) => apiClient.post<AuthResponse>('/auth/reset-password', input),
}
