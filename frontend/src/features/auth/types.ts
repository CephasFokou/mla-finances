import type { CurrentUser } from '../../store/authStore'

export type { CurrentUser }

export interface AuthResponse {
  token: string
  expiresAt: string
  user: CurrentUser
}

export interface LoginInput {
  email: string
  password: string
}

export interface ActivateAccountInput {
  token: string
  password: string
}

export interface ForgotPasswordInput {
  email: string
}

export interface ResetPasswordInput {
  token: string
  password: string
}

/** Email ou numéro WhatsApp : le code part là où il a été saisi. */
export interface LoginCodeInput {
  identifier: string
}

export interface LoginOptions {
  whatsapp: boolean
}

export interface LoginCodeVerifyInput {
  identifier: string
  code: string
}
