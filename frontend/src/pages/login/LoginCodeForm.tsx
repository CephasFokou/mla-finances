import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { Icon } from '../../components/ui/Icon'
import ui from '../../components/ui/ui.module.scss'
import {
  useLoginOptionsQuery,
  useRequestLoginCodeMutation,
  useVerifyLoginCodeMutation,
} from '../../features/auth/hooks'
import { ApiError } from '../../lib/apiClient'
import { useAuthStore } from '../../store/authStore'
import styles from './LoginPage.module.scss'

const RESEND_SECONDS = 60
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^\+?[\d\s.()-]{8,20}$/

/** Numéro masqué à l'étape 2 : seuls les 4 derniers chiffres restent lisibles. */
function maskPhone(phone: string) {
  return `•••• ${phone.replace(/\D/g, '').slice(-4)}`
}

/**
 * Connexion par code : 1) l'adresse email ou, si le serveur le propose, le numéro WhatsApp, 2) le code à 6 chiffres
 * reçu là où il a été saisi. Le serveur répond toujours de
 * la même façon à l'étape 1 (on ne dit jamais si un compte existe). Un nouveau code au plus toutes les 60 s.
 */
export function LoginCodeForm({ otherWay }: { otherWay: ReactNode }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const setSession = useAuthStore((state) => state.setSession)
  const requestCode = useRequestLoginCodeMutation()
  const verifyCode = useVerifyLoginCodeMutation()
  const whatsapp = useLoginOptionsQuery().data?.whatsapp ?? false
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
      await requestCode.mutateAsync({ identifier: address })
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
      const response = await verifyCode.mutateAsync({ identifier: sentTo, code })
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
    const valid = EMAIL.test(email.trim()) || (whatsapp && PHONE.test(email.trim()))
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
          <p className={styles.lead}>{t('login.lead')}</p>
        </div>
        <label className={ui.field} htmlFor="code-email">
          {t(whatsapp ? 'login.code.identifierWhatsApp' : 'login.code.identifier')}
          <input
            id="code-email"
            type={whatsapp ? 'text' : 'email'}
            autoComplete={whatsapp ? 'username' : 'email'}
            placeholder={t('login.emailPlaceholder')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <span className={ui.hint}>{t('login.code.lead')}</span>
        </label>
        {errorBanner}
        <button
          className={`${ui.btn} ${ui.btnPrimary} ${styles.submit}`}
          type="submit"
          disabled={!valid || requestCode.isPending}
        >
          {t('login.code.send')}
        </button>
        {otherWay}
      </form>
    )
  }

  const digits = code.replace(/\D/g, '')
  const byWhatsApp = !sentTo.includes('@')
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
        <p className={styles.lead}>
          {byWhatsApp
            ? t('login.code.sentToWhatsApp', { phone: maskPhone(sentTo) })
            : t('login.code.sentTo', { email: sentTo })}
        </p>
      </div>
      <label className={ui.field} htmlFor="login-code">
        {t(byWhatsApp ? 'login.code.labelWhatsApp' : 'login.code.label')}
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
        {!byWhatsApp && <span className={ui.hint}>{t('login.code.spam')}</span>}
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
          {t(byWhatsApp ? 'login.code.otherPhone' : 'login.code.otherEmail')}
        </button>
      </div>
    </form>
  )
}
