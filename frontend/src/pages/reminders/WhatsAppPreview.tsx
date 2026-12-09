import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import styles from './WhatsAppPreview.module.scss'

/**
 * Aperçu d'un message WhatsApp tel que le membre le voit : bulle, gras / italique / barré rendus,
 * boutons de réponse sous la bulle. C'est seulement un affichage : le texte reçu n'est pas modifié,
 * et l'envoi passe par le modèle approuvé chez Meta (le serveur le construit lui-même).
 */
export function WhatsAppPreview({ text }: { text: string }) {
  const { t } = useTranslation()
  const lines = text.split('\n')
  // Dernière ligne « [Bien reçu] [C'est déjà fait] … » : ce sont les boutons du modèle.
  const last = lines.at(-1) ?? ''
  const buttons = /^(\s*\[[^\]]+\]\s*)+$/.test(last)
    ? [...last.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1])
    : []
  const body = buttons.length ? lines.slice(0, -1) : lines

  return (
    <div className={styles.chat}>
      <div className={styles.bubble}>
        {body.map((line, i) => (
          <span key={i} className={styles.line}>
            {line ? formatLine(line) : ' '}
          </span>
        ))}
        <span className={styles.time}>{t('reminders.preview.waTime')}</span>
      </div>
      {buttons.length > 0 && (
        <div className={styles.buttons}>
          {buttons.map((label) => (
            <span key={label} className={styles.button}>
              {label}
            </span>
          ))}
        </div>
      )}
      <p className={styles.note}>{t('reminders.preview.waNote')}</p>
    </div>
  )
}

const MARKS: Record<string, (children: ReactNode, key: number) => ReactNode> = {
  '*': (c, k) => <strong key={k}>{c}</strong>,
  _: (c, k) => <em key={k}>{c}</em>,
  '~': (c, k) => <s key={k}>{c}</s>,
}

/** Mise en forme WhatsApp d'une ligne : *gras*, _italique_, ~barré~ (sans HTML injecté). */
function formatLine(line: string): ReactNode[] {
  const out: ReactNode[] = []
  // Sans « lookbehind » : les anciens iPhone ne le comprennent pas.
  const pattern = /([*_~])(\S(?:.*?\S)?)\1/g
  let index = 0
  let key = 0
  for (const match of line.matchAll(pattern)) {
    const start = match.index ?? 0
    if (start > index) out.push(line.slice(index, start))
    const mark = match[1] as keyof typeof MARKS
    out.push(MARKS[mark]?.(formatLine(match[2] ?? ''), key++))
    index = start + match[0].length
  }
  if (index < line.length) out.push(line.slice(index))
  return out
}
