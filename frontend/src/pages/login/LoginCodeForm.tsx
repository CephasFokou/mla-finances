import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { Icon } from '../../components/ui/Icon'
import ui from '../../components/ui/ui.module.scss'
import { useRequestLoginCodeMutation, useVerifyLoginCodeMutation } from '../../features/auth/hooks'
import { ApiError } from '../../lib/apiClient'
import { useAuthStore } from '../../store/authStore'
import styles from './LoginPage.module.scss'

const RESEND_SECONDS = 60
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Connexion par code : 1) l'adresse email, 2) le code à 6 chiffres reçu par email. Le serveur répond toujours de
 * la même façon à l'étape 1 (on ne dit jamais si un compte existe). Un nouveau code au plus toutes les 60 s.
 */
export function LoginCodeForm({ onUsePassword }: { onUsePassword: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const setSession = useAuthStore((state) => state.setSession)
  const requestCode = useRequestLoginCodeMutation()
  const verifyCode = useVerifyLoginCodeMutation()
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [wait, setWait] = useState(0)

  useEffect(() => {
    if (wait <= 0) return
    const timer = window.setTimeout(() => setWait((w) => w - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [wait])

  const send = async (address: string) => {
    setError(null)
    try {
      await requestCode.mutateAsync({ email: address })
      setSentTo(address)
      setCode('')
      setWait(RESEND_SECONDS)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('login.genericError'))
    }
  }

  const submitCode = async () => {
    if (!sentTo) return
    setError(null)
    try {
      const response = await verifyCode.mutateAsync({ email: sentTo, code })
      setSession(response.token, response.user)
      navigate('/')
    } catch (e) {
      setError(e instanceof ApiError && e.status === 401 ? t('login.code.invalid') : t('login.genericError'))
    }
  }

  const errorBanner = error && (
    <div className={`${ui.banner} ${ui.bannerRed}`} role="alert">
      <Icon name="alert" size={17} />
      <div>{error}</div>
    </div>
  )

  if (!sentTo) {
    const valid = EMAIL.test(email.trim())
    return (
      <form
        className={styles.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) void send(email.trim())
        }}
      >
        <div>
          <h1>{t('login.title')}</h1>
          <p className={styles.lead}>{t('login.code.lead')}</p>
        </div>
        <label className={ui.field} htmlFor="code-email">
          {t('login.email')}
          <input
            id="code-email"
            type="email"
            autoComplete="email"
            placeholder={t('login.emailPlaceholder')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {errorBanner}
        <button
          className={`${ui.btn} ${ui.btnPrimary} ${styles.submit}`}
          type="submit"
          disabled={!valid || requestCode.isPending}
        >
          {t('login.code.send')}
        </button>
        <button type="button" className={styles.forgot} onClick={onUsePassword}>
          {t('login.usePassword')}
        </button>
      </form>
    )
  }

  const digits = code.replace(/\D/g, '')
  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (digits.length === 6) void submitCode()
      }}
    >
      <div>
        <h1>{t('login.title')}</h1>
        <p className={styles.lead}>{t('login.code.sentTo', { email: sentTo })}</p>
      </div>
      <label className={ui.field} htmlFor="login-code">
        {t('login.code.label')}
        <input
          id="login-code"
          className={styles.codeInput}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          placeholder="123456"
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))}
        />
        <span className={ui.hint}>{t('login.code.spam')}</span>
      </label>
      {errorBanner}
      <button
        className={`${ui.btn} ${ui.btnPrimary} ${styles.submit}`}
        type="submit"
        disabled={digits.length !== 6 || verifyCode.isPending}
      >
        {t('login.code.submit')}
      </button>
      <div className={styles.codeLinks}>
        <button
          type="button"
          className={styles.forgot}
          disabled={wait > 0 || requestCode.isPending}
          onClick={() => void send(sentTo)}
        >
          {wait > 0 ? t('login.code.resendIn', { seconds: wait }) : t('login.code.resend')}
        </button>
        <button
          type="button"
          className={styles.forgot}
          onClick={() => {
            setSentTo(null)
            setError(null)
          }}
        >
          {t('login.code.otherEmail')}
        </button>
      </div>
    </form>
  )
}
