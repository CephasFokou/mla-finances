import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import styles from './FormSteps.module.scss'

const PHONE_QUERY = '(max-width: 640px)'

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(PHONE_QUERY)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

/** Vrai sur un écran de téléphone (même seuil que le mixin `bp.phone`). */
export function useIsPhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  )
}

export interface StepDef<F extends string> {
  title: string
  fields: F[]
}

/**
 * Formulaire en étapes sur téléphone, d'un seul tenant sur ordinateur. `validate` vérifie les champs
 * de l'étape avant de passer à la suivante (typiquement `trigger` de react-hook-form).
 */
export function useFormSteps<F extends string>(
  steps: StepDef<F>[],
  validate: (fields: F[]) => Promise<boolean>,
) {
  const isPhone = useIsPhone()
  const [index, setIndex] = useState(0)
  const last = index === steps.length - 1
  const go = (n: number) => {
    setIndex(Math.min(Math.max(n, 0), steps.length - 1))
    window.scrollTo({ top: 0 })
  }
  return {
    isPhone,
    index,
    last,
    count: steps.length,
    title: steps[index]?.title ?? '',
    /** Le bloc de l'étape n est-il affiché ? (toujours vrai hors téléphone) */
    shows: (n: number) => !isPhone || index === n,
    next: async () => {
      if (await validate(steps[index]?.fields ?? [])) go(index + 1)
    },
    back: () => go(index - 1),
    /** Après un envoi refusé : revenir à la première étape qui contient une erreur. */
    goToError: (errorFields: string[]) => {
      const n = steps.findIndex((s) => s.fields.some((f) => errorFields.includes(f)))
      if (n >= 0) go(n)
    },
  }
}

type Steps = ReturnType<typeof useFormSteps>

/** Haut de l'étape : barre de progression, « Étape 2 sur 4 » et le titre de l'étape. */
export function StepHeader({ steps }: { steps: Steps }) {
  const { t } = useTranslation()
  if (!steps.isPhone) return null
  return (
    <div className={styles.header}>
      <div className={styles.bar} aria-hidden="true">
        {Array.from({ length: steps.count }, (_, i) => (
          <span key={i} className={i <= steps.index ? styles.barOn : undefined} />
        ))}
      </div>
      <p className={styles.counter}>{t('steps.counter', { n: steps.index + 1, count: steps.count })}</p>
      <h2 className={styles.title}>{steps.title}</h2>
    </div>
  )
}

/** Barre fixe en bas : Précédent / Suivant, puis le bouton d'envoi à la dernière étape. */
export function StepFooter({
  steps,
  submit,
  cancel,
}: {
  steps: Steps
  submit: ReactNode
  cancel: ReactNode
}) {
  const { t } = useTranslation()
  if (!steps.isPhone) return null
  return (
    <>
      {/* Réserve la place de la barre fixe pour que le dernier champ reste visible. */}
      <div className={styles.spacer} aria-hidden="true" />
      <div className={styles.footer}>
        {steps.index === 0 ? (
          cancel
        ) : (
          <button type="button" className={styles.secondary} onClick={steps.back}>
            {t('steps.back')}
          </button>
        )}
        {steps.last ? (
          submit
        ) : (
          <button type="button" className={styles.primary} onClick={() => void steps.next()}>
            {t('steps.next')}
          </button>
        )}
      </div>
    </>
  )
}
