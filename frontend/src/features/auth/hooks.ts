import { useMutation, useQuery } from '@tanstack/react-query'

import { authApi } from './api'
import type {
  ActivateAccountInput,
  ForgotPasswordInput,
  LoginCodeInput,
  LoginCodeVerifyInput,
  LoginInput,
  ResetPasswordInput,
} from './types'

export function useLoginMutation() {
  return useMutation({ mutationFn: (input: LoginInput) => authApi.login(input) })
}

export function useActivateAccountMutation() {
  return useMutation({ mutationFn: (input: ActivateAccountInput) => authApi.activate(input) })
}

export function useForgotPasswordMutation() {
  return useMutation({ mutationFn: (input: ForgotPasswordInput) => authApi.forgotPassword(input) })
}

export function useResetPasswordMutation() {
  return useMutation({ mutationFn: (input: ResetPasswordInput) => authApi.resetPassword(input) })
}

export function useRequestLoginCodeMutation() {
  return useMutation({ mutationFn: (input: LoginCodeInput) => authApi.requestLoginCode(input) })
}

export function useVerifyLoginCodeMutation() {
  return useMutation({ mutationFn: (input: LoginCodeVerifyInput) => authApi.verifyLoginCode(input) })
}

/** Le numéro WhatsApp n'est proposé que si le serveur peut y envoyer le code. */
export function useLoginOptionsQuery() {
  return useQuery({
    queryKey: ['auth', 'login-options'],
    queryFn: authApi.loginOptions,
    staleTime: Infinity,
    retry: false,
  })
}
