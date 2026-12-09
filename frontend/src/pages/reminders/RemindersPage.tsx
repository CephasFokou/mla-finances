import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'

import { FilterBar, FilterField, FilterTabs } from '../../components/ui/FilterBar'
import { Icon } from '../../components/ui/Icon'
import { IconButton } from '../../components/ui/IconButton'
import { Stat, StatGrid } from '../../components/ui/Stat'
import ui from '../../components/ui/ui.module.scss'
import {
  useBulkReminderMutation,
  useCloseReminderMutation,
  useAcknowledgeReminderMutation,
  useReminderCaseQuery,
  useReminderOverviewQuery,
  useReminderPreviewQuery,
  useReminderReasonsQuery,
  useResetReminderMutation,
  useSendReminderMutation,
} from '../../features/reminders/hooks'
import type {
  ReminderChannel,
  ReminderBulkResult,
  ReminderCaseStatus,
  ReminderMonthStatus,
  ReminderRow,
  ReminderSendResult,
} from '../../features/reminders/types'
import { ApiError } from '../../lib/apiClient'
import { formatDate, formatDateTime, formatFcfa } from '../../lib/format'
import styles from './RemindersPage.module.scss'
import { WhatsAppPreview } from './WhatsAppPreview'

type Filter = 'all' | 'unpaid' | 'remindable' | 'reminded' | 'toRead' | 'notFound'
/** Vues principales (toujours visibles) ; les autres sont dans le panneau « Filtres ». */
const MAIN_FILTERS: Filter[] = ['unpaid', 'remindable', 'toRead']
const OTHER_FILTERS: Filter[] = ['notFound', 'reminded', 'all']

const MONTH_PILL: Record<ReminderMonthStatus, string | undefined> = {
  PAID: ui.pillGreen,
  UNPAID: ui.pillAmber,
  IN_PROGRESS: ui.pillNavy,
}

const CASE_PILL: Partial<Record<ReminderCaseStatus, string | undefined>> = {
  A_RELANCER: ui.pillGrey,
  EN_ATTENTE_REPONSE: ui.pillNavy,
  ACCUSE: ui.pillNavy,
  PROMIS: ui.pillNavy,
  VERIFICATION: ui.pillAmber,
  DECLARE_NON_RETROUVE: ui.pillRed,
  REGLE: ui.pillGreen,
  SANS_SUITE: ui.pillGrey,
}

/** Mois courant à Douala (« 2026-11 ») : c'est le seul mois relançable. */
function currentDoualaMonth(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Douala', year: 'numeric', month: '2-digit' })
    .format(new Date())
    .slice(0, 7)
}

/** « 2026-12 » → « 2026-11 » (janvier → décembre de l'année précédente). */
function previousMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  if (!y || !m) return month
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

// Écran « Relances » : un motif (contribution mensuelle d'un mois, ou collecte relançable — lot 2 bis), ses membres
// concernés, relance individuelle (avec aperçu exact) ou groupée. Le serveur décide seul de l'éligibilité (délais,
// maximum, plage horaire, échéance, ciblage) : un bouton grisé affiche son motif au survol.
// « month » porte le motif : « 2026-11 » pour un mois, « P12 » pour la collecte n° 12 (voir features/reminders/api).
export function RemindersPage() {
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()
  // Lien « Ouvrir les relances » de la fiche d'une collecte : /reminders?projectId=12.
  const [month, setMonth] = useState(() => {
    const projectId = Number(searchParams.get('projectId'))
    return projectId > 0 ? `P${projectId}` : currentDoualaMonth()
  })
  const reasons = useReminderReasonsQuery()
  const isProject = month.startsWith('P')
  const [filter, setFilter] = useState<Filter>('unpaid')
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [previewFor, setPreviewFor] = useState<ReminderRow | null>(null)
  const [caseFor, setCaseFor] = useState<ReminderRow | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  const { data, isLoading, isError } = useReminderOverviewQuery(month)
  // Début de mois : les relances du mois en cours ne sont pas encore ouvertes. On regarde alors le
  // mois précédent, souvent encore à relancer, et on propose d'y aller en un geste.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Douala' }).format(new Date())
  const notOpenYet = !isProject && month === currentDoualaMonth() && !!data?.openFrom && today < data.openFrom
  const prevMonth = previousMonth(month)
  const previous = useReminderOverviewQuery(prevMonth, notOpenYet)
  const prevRemindable = notOpenYet ? (previous.data?.summary.remindable ?? 0) : 0

  const rows = useMemo(() => {
    const all = data?.rows ?? []
    switch (filter) {
      case 'unpaid':
        return all.filter((r) => r.monthStatus !== 'PAID')
      case 'remindable':
        return all.filter((r) => r.canRemind)
      case 'toRead':
        return all.filter((r) => r.needsAttention)
      case 'notFound':
        return all.filter((r) => r.caseStatus === 'DECLARE_NON_RETROUVE')
      case 'reminded':
        return all.filter((r) => r.reminderCount > 0)
      default:
        return all
    }
  }, [data, filter])

  const selectable = rows.filter((r) => r.canRemind)
  const selectedRows = (data?.rows ?? []).filter((r) => selected.has(r.donorId))

  const changeMotive = (value: string) => {
    setMonth(value === 'MONTHLY' ? currentDoualaMonth() : value)
    setSelected(new Set())
    setNotice(null)
  }

  const changeMonth = (value: string) => {
    setMonth(value || currentDoualaMonth())
    setSelected(new Set())
    setNotice(null)
  }

  const toggle = (donorId: number, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (checked) next.add(donorId)
      else next.delete(donorId)
      return next
    })
  }

  const toggleAll = (checked: boolean) => {
    setSelected(checked ? new Set(selectable.map((r) => r.donorId)) : new Set())
  }

  return (
    <section>
      <header className={ui.pageHead}>
        <div>
          <h1>{t('reminders.title')}</h1>
          {data && data.reason === 'PROJECT' && (
            <p>
              {t('reminders.subtitleProject', {
                name: data.monthLabel,
                note: data.projectNote ?? '',
                openFrom: data.openFrom ? formatDate(data.openFrom) : '—',
                due: data.dueDate ? formatDate(data.dueDate) : '—',
              })}
            </p>
          )}
          {data && data.reason !== 'PROJECT' && (
            <p>
              {t('reminders.subtitle', {
                month: data.monthLabel,
                openFrom: formatDate(data.openFrom),
                due: formatDate(data.dueDate),
              })}
            </p>
          )}
        </div>
        <div className={`${styles.headActions} ${ui.desktopOnly}`}>
          <button
            type="button"
            className={`${ui.btn} ${ui.btnPrimary}`}
            disabled={selectedRows.length === 0}
            onClick={() => setBulkOpen(true)}
          >
            <Icon name="repeat" strokeWidth={2.4} />
            {t('reminders.bulk.button', { count: selectedRows.length })}
          </button>
        </div>
      </header>

      {data && !data.enabled && (
        <div
          className={`${ui.banner} ${ui.bannerAmber}`}
          role="status"
          style={{ marginBottom: 'var(--space-4)' }}
        >
          <Icon name="alert" size={16} />
          <div>{t('reminders.disabled')}</div>
        </div>
      )}
      {data && !data.currentMonth && (
        <div
          className={`${ui.banner} ${ui.bannerAmber}`}
          role="status"
          style={{ marginBottom: 'var(--space-4)' }}
        >
          <Icon name="clock" size={16} />
          <div>{t(data.reason === 'PROJECT' ? 'reminders.readOnlyProject' : 'reminders.readOnlyMonth')}</div>
        </div>
      )}
      {prevRemindable > 0 && previous.data && data && (
        <div
          className={`${ui.banner} ${ui.bannerAmber} ${styles.prevBanner}`}
          role="status"
          style={{ marginBottom: 'var(--space-4)' }}
        >
          <Icon name="clock" size={16} />
          <div>
            {t('reminders.previousMonth.text', {
              month: data.monthLabel,
              date: formatDate(data.openFrom),
              count: prevRemindable,
              previous: previous.data.monthLabel,
            })}
          </div>
          <button
            type="button"
            className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
            onClick={() => changeMonth(prevMonth)}
          >
            {t('reminders.previousMonth.go', { previous: previous.data.monthLabel })}
          </button>
        </div>
      )}
      {notice && (
        <div
          className={`${ui.banner} ${notice.ok ? ui.bannerGreen : ui.bannerRed}`}
          role="status"
          style={{ marginBottom: 'var(--space-4)' }}
        >
          <Icon name={notice.ok ? 'check' : 'alert'} size={16} />
          <div>{notice.text}</div>
        </div>
      )}

      {data && (
        <StatGrid compact>
          <Stat
            label={t('reminders.kpi.upToDate')}
            value={`${data.summary.upToDate} / ${data.summary.members}`}
          />
          <Stat label={t('reminders.kpi.unpaid')} value={data.summary.unpaid} />
          <Stat label={t('reminders.kpi.remindable')} value={data.summary.remindable} />
          <Stat label={t('reminders.kpi.sent')} value={data.summary.remindersSent} />
        </StatGrid>
      )}

      <FilterBar
        primary={
          <FilterTabs<Filter>
            label={t('reminders.filters.label')}
            value={filter}
            onChange={setFilter}
            options={MAIN_FILTERS.map((f) => ({ value: f, label: t(`reminders.filters.${f}`) }))}
          />
        }
        activeCount={
          (isProject ? 1 : 0) +
          (!isProject && month !== currentDoualaMonth() ? 1 : 0) +
          (OTHER_FILTERS.includes(filter) ? 1 : 0)
        }
        onReset={() => {
          changeMotive('MONTHLY')
          setFilter('unpaid')
        }}
      >
        <FilterField label={t('reminders.motive')}>
          <select value={isProject ? month : 'MONTHLY'} onChange={(e) => changeMotive(e.target.value)}>
            <option value="MONTHLY">{t('reminders.motiveMonthly')}</option>
            {(reasons.data ?? [])
              .filter((r) => r.reason === 'PROJECT' && r.projectId !== null)
              .map((r) => (
                <option key={r.projectId} value={`P${r.projectId}`}>
                  {r.label}
                </option>
              ))}
            {isProject && !(reasons.data ?? []).some((r) => `P${r.projectId}` === month) && data && (
              <option value={month}>{data.monthLabel}</option>
            )}
          </select>
        </FilterField>
        {!isProject && (
          <FilterField label={t('reminders.month')}>
            <input
              type="month"
              value={month}
              max={currentDoualaMonth()}
              onChange={(e) => changeMonth(e.target.value)}
            />
          </FilterField>
        )}
        <FilterField label={t('reminders.filters.otherViews')}>
          <select
            value={OTHER_FILTERS.includes(filter) ? filter : ''}
            onChange={(e) => setFilter((e.target.value || 'unpaid') as Filter)}
          >
            <option value="">{t('reminders.filters.noOther')}</option>
            {OTHER_FILTERS.map((f) => (
              <option key={f} value={f}>
                {t(`reminders.filters.${f}`)}
              </option>
            ))}
          </select>
        </FilterField>
      </FilterBar>

      <div className={`${ui.card} ${ui.cardFlush}`}>
        {isLoading && (
          <div className={styles.skeletons} role="status" aria-label={t('reminders.loading')}>
            {[100, 96, 92, 88].map((width, index) => (
              <div key={index} className={ui.skel} style={{ width: `${width}%` }} />
            ))}
          </div>
        )}
        {isError && (
          <div className={ui.emptyState}>
            <div className={ui.emptyIcon}>
              <Icon name="alert" size={24} />
            </div>
            <h4>{t('reminders.error')}</h4>
          </div>
        )}
        {!isLoading && !isError && rows.length === 0 && (
          <div className={ui.emptyState}>
            <div className={ui.emptyIcon}>
              <Icon name="check" size={24} />
            </div>
            <h4>{t('reminders.empty')}</h4>
          </div>
        )}
        {!isLoading && !isError && rows.length > 0 && data && (
          <div className={ui.tableWrap}>
            <table className={`${ui.table} ${styles.remindTable}`}>
              <thead>
                <tr>
                  <th className={styles.checkCell}>
                    <input
                      type="checkbox"
                      aria-label={t('reminders.selectAll')}
                      disabled={selectable.length === 0}
                      checked={selectable.length > 0 && selectable.every((r) => selected.has(r.donorId))}
                      onChange={(e) => toggleAll(e.target.checked)}
                    />
                  </th>
                  <th>{t('reminders.columns.member')}</th>
                  {!isProject && <th className={ui.num}>{t('reminders.columns.expected')}</th>}
                  <th>{t(isProject ? 'reminders.columns.project' : 'reminders.columns.month')}</th>
                  <th>{t('reminders.columns.lastReminder')}</th>
                  <th>{t('reminders.columns.case')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.donorId}>
                    <td className={styles.checkCell}>
                      <input
                        type="checkbox"
                        aria-label={t('reminders.select', { name: row.label })}
                        disabled={!row.canRemind}
                        checked={selected.has(row.donorId)}
                        onChange={(e) => toggle(row.donorId, e.target.checked)}
                      />
                    </td>
                    <td className={styles.memberCell}>
                      <div className={ui.cellMain}>{row.label}</div>
                      <div className={ui.cellSub}>
                        {t(`reminders.role.${row.role}`)}
                        {' · '}
                        {row.hasEmail ? t('reminders.contact.email') : t('reminders.contact.noEmail')}
                      </div>
                      {!row.canRemind && row.blockedReason && (
                        <div className={`${styles.blockedPhone} ${ui.phoneOnly}`}>{row.blockedReason}</div>
                      )}
                    </td>
                    {!isProject && (
                      <td
                        className={`${ui.num} ${ui.cellSub} ${styles.infoCell}`}
                        data-label={t('reminders.columns.expected')}
                      >
                        {formatFcfa(row.expectedAmount ?? 0)}
                      </td>
                    )}
                    <td
                      className={styles.infoCell}
                      data-label={t(isProject ? 'reminders.columns.project' : 'reminders.columns.month')}
                    >
                      <span className={`${ui.pill} ${MONTH_PILL[row.monthStatus]}`}>
                        {t(
                          `${isProject ? 'reminders.projectStatus' : 'reminders.monthStatus'}.${row.monthStatus}`,
                        )}
                      </span>
                    </td>
                    <td className={styles.infoCell} data-label={t('reminders.columns.lastReminder')}>
                      {row.lastReminderAt ? (
                        <>
                          <div className={ui.cellMain}>{formatDateTime(row.lastReminderAt)}</div>
                          <div className={ui.cellSub}>
                            {t('reminders.count', { count: row.reminderCount, max: data.maxReminders })}
                            {row.lastDeliveries.map((d) => (
                              <span key={d.channel}>
                                {' · '}
                                {t(`reminders.channel.${d.channel}`)} {t(`reminders.delivery.${d.status}`)}
                              </span>
                            ))}
                          </div>
                        </>
                      ) : row.lastReminderScheduledFor ? (
                        <div className={ui.cellSub}>
                          {t('reminders.scheduledFor', {
                            date: formatDateTime(row.lastReminderScheduledFor),
                          })}
                        </div>
                      ) : (
                        <span className={ui.cellSub}>—</span>
                      )}
                    </td>
                    <td className={styles.infoCell} data-label={t('reminders.columns.case')}>
                      {row.caseStatus ? (
                        <button type="button" className={styles.caseLink} onClick={() => setCaseFor(row)}>
                          <span className={`${ui.pill} ${CASE_PILL[row.caseStatus] ?? ui.pillGrey}`}>
                            {t(`reminders.caseStatus.${row.caseStatus}`)}
                          </span>
                        </button>
                      ) : (
                        <span className={ui.cellSub}>—</span>
                      )}
                      {row.caseStatus === 'PROMIS' && row.promisedDate && (
                        <div className={ui.cellSub}>
                          {t('reminders.promisedOn', { date: formatDate(row.promisedDate) })}
                        </div>
                      )}
                      {row.needsAttention && (
                        <div>
                          <span className={`${ui.pill} ${ui.pillAmber}`}>{t('reminders.toRead')}</span>
                        </div>
                      )}
                    </td>
                    <td className={styles.actionCell}>
                      <div className={styles.rowActions}>
                        <span title={row.blockedReason ?? undefined}>
                          <IconButton
                            icon="send"
                            tone={row.canRemind ? 'primary' : 'default'}
                            label={
                              row.canRemind || !row.canForce
                                ? t('reminders.remind')
                                : t('reminders.forceRemind')
                            }
                            disabled={!row.canRemind && !row.canForce}
                            onClick={() => setPreviewFor(row)}
                          />
                        </span>
                        {!row.canRemind && row.blockedReason && (
                          <div className={styles.blockedReason}>{row.blockedReason}</div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {previewFor && (
        <PreviewDialog
          row={previewFor}
          month={month}
          onClose={() => setPreviewFor(null)}
          onDone={(text, ok) => {
            setPreviewFor(null)
            setNotice({ ok, text })
          }}
        />
      )}
      {caseFor && <CaseDialog row={caseFor} month={month} onClose={() => setCaseFor(null)} />}
      {bulkOpen && (
        <BulkDialog
          rows={selectedRows}
          month={month}
          onClose={() => setBulkOpen(false)}
          onDone={() => setSelected(new Set())}
        />
      )}
      {/* Téléphone / tablette : la relance groupée apparaît en barre fixe dès qu'on coche quelqu'un. */}
      {selectedRows.length > 0 && <div className={styles.bulkSpacer} aria-hidden="true" />}
      {selectedRows.length > 0 && (
        <div className={styles.bulkBar}>
          <span>{t('reminders.bulk.selected', { count: selectedRows.length })}</span>
          <button type="button" className={`${ui.btn} ${ui.btnPrimary}`} onClick={() => setBulkOpen(true)}>
            <Icon name="send" size={16} />
            {t('reminders.remind')}
          </button>
        </div>
      )}
    </section>
  )
}

function useErrorMessage() {
  const { t } = useTranslation()
  return (error: unknown) => (error instanceof ApiError ? error.message : t('reminders.genericError'))
}

function sendSummary(
  t: (key: string, options?: Record<string, unknown>) => string,
  label: string,
  r: ReminderSendResult,
) {
  if (r.queued && r.scheduledFor)
    return t('reminders.result.queued', { name: label, date: formatDateTime(r.scheduledFor) })
  if (r.sent) return t('reminders.result.sent', { name: label })
  const error = r.deliveries.find((d) => d.error)?.error ?? ''
  return t('reminders.result.failed', { name: label, error })
}

/** Heure de Douala : les membres sont au Cameroun. */
function isNightInDouala(at: number): boolean {
  const hour = Number(
    new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Africa/Douala' }).format(
      new Date(at),
    ),
  )
  return hour >= 21 || hour < 7
}

interface SendTiming {
  later: boolean
  hours: number
  minutes: number
}

const NOW: SendTiming = { later: false, hours: 1, minutes: 0 }

function delayOf(timing: SendTiming): number {
  return timing.later ? Math.max(0, timing.hours) * 60 + Math.max(0, timing.minutes) : 0
}

// Moment de l'envoi (lot 3) : maintenant, ou « dans x h y min » ; plus de plage horaire, un avertissement la nuit.
function SendTimingFields({ value, onChange }: { value: SendTiming; onChange: (next: SendTiming) => void }) {
  const { t } = useTranslation()
  const delay = delayOf(value)
  // Heure d'ouverture de la fenêtre : sert au « Départ prévu » et à l'avertissement de nuit.
  const [openedAt] = useState(() => Date.now())
  const night = useMemo(() => isNightInDouala(openedAt), [openedAt])
  return (
    <div className={styles.timing}>
      <div className={styles.timingChoices} role="radiogroup" aria-label={t('reminders.timing.label')}>
        <label>
          <input type="radio" checked={!value.later} onChange={() => onChange({ ...value, later: false })} />
          {t('reminders.timing.now')}
        </label>
        <label>
          <input type="radio" checked={value.later} onChange={() => onChange({ ...value, later: true })} />
          {t('reminders.timing.in')}
        </label>
        {value.later && (
          <span className={styles.timingDelay}>
            <input
              type="number"
              min={0}
              max={168}
              aria-label={t('reminders.timing.hours')}
              value={value.hours}
              onChange={(e) =>
                onChange({ ...value, hours: Math.min(168, Math.max(0, Number(e.target.value) || 0)) })
              }
            />
            {t('reminders.timing.h')}
            <input
              type="number"
              min={0}
              max={59}
              step={5}
              aria-label={t('reminders.timing.minutes')}
              value={value.minutes}
              onChange={(e) =>
                onChange({ ...value, minutes: Math.min(59, Math.max(0, Number(e.target.value) || 0)) })
              }
            />
            {t('reminders.timing.min')}
          </span>
        )}
      </div>
      {value.later && delay > 0 && (
        <span className={ui.hint}>
          {t('reminders.timing.at', {
            date: formatDateTime(new Date(openedAt + delay * 60000).toISOString()),
          })}
        </span>
      )}
      {!value.later && night && (
        <span className={ui.hint}>
          <Icon name="alert" size={14} /> {t('reminders.timing.night')}
        </span>
      )}
    </div>
  )
}

function PreviewDialog({
  row,
  month,
  onClose,
  onDone,
}: {
  row: ReminderRow
  month: string
  onClose: () => void
  onDone: (text: string, ok: boolean) => void
}) {
  const { t } = useTranslation()
  const errorMessage = useErrorMessage()
  const { data, isLoading, isError } = useReminderPreviewQuery(row.donorId, month)
  const sendMutation = useSendReminderMutation()
  const [error, setError] = useState<string | null>(null)
  const [timing, setTiming] = useState<SendTiming>(NOW)
  const force = !!data && !data.canRemind && data.canForce
  // Deux onglets : l'aperçu WhatsApp (s'il existe) et l'email. WhatsApp d'abord : c'est le canal
  // que les membres lisent le plus.
  const tabs: ReminderChannel[] = data?.whatsappText ? ['WHATSAPP', 'EMAIL'] : ['EMAIL']
  const [chosenTab, setTab] = useState<ReminderChannel | null>(null)
  const tab = chosenTab && tabs.includes(chosenTab) ? chosenTab : (tabs[0] ?? 'EMAIL')
  const recipient = data?.channels.find((c) => c.channel === tab)

  const send = async () => {
    setError(null)
    try {
      const result = await sendMutation.mutateAsync({
        donorId: row.donorId,
        month,
        force,
        delayMinutes: delayOf(timing),
      })
      onDone(sendSummary(t, row.label, result), result.sent || result.queued)
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div
        className={`${styles.modal} ${styles.modalWide} ${styles.previewDialog}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reminder-preview-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.modalHead}>
          <span className={`${styles.modalIcon} ${styles.iconNavy}`}>
            <Icon name="repeat" size={18} />
          </span>
          <h3 id="reminder-preview-title">{t('reminders.preview.title', { name: row.label })}</h3>
        </div>
        {data && tabs.length > 1 && (
          <div className={styles.previewTabs} role="tablist">
            {tabs.map((channel) => (
              <button
                key={channel}
                type="button"
                role="tab"
                aria-selected={tab === channel}
                className={tab === channel ? styles.previewTabOn : undefined}
                onClick={() => setTab(channel)}
              >
                <Icon name={channel === 'WHATSAPP' ? 'send' : 'mail'} size={16} />
                {t(`reminders.channel.${channel}`)}
              </button>
            ))}
          </div>
        )}
        <div className={styles.modalBody}>
          {isLoading && <div className={ui.skel} style={{ height: 240 }} />}
          {isError && <span className={ui.error}>{t('reminders.preview.error')}</span>}
          {data && data.channels.length === 0 && <p>{t('reminders.preview.noChannel')}</p>}
          {data && (
            <>
              <p className={styles.previewTo}>
                {recipient
                  ? t('reminders.preview.toOne', { recipient: recipient.recipient })
                  : t('reminders.preview.notSentOn', { channel: t(`reminders.channel.${tab}`) })}
              </p>
              {tab === 'WHATSAPP' && data.whatsappText ? (
                <WhatsAppPreview text={data.whatsappText} />
              ) : (
                <>
                  <p className={ui.cellMain}>{data.subject}</p>
                  <iframe
                    title={t('reminders.preview.frameTitle')}
                    className={styles.previewFrame}
                    sandbox=""
                    srcDoc={data.html}
                  />
                </>
              )}
              {force && data.blockedReason && (
                <div className={`${ui.banner} ${ui.bannerAmber}`} role="status">
                  <Icon name="alert" size={16} />
                  <div>{t('reminders.preview.forceHint', { reason: data.blockedReason })}</div>
                </div>
              )}
              {!data.canRemind && !data.canForce && data.blockedReason && (
                <span className={ui.error}>{data.blockedReason}</span>
              )}
              {(data.canRemind || data.canForce) && <SendTimingFields value={timing} onChange={setTiming} />}
            </>
          )}
          {error && <span className={ui.error}>{error}</span>}
        </div>
        <div className={styles.modalFoot}>
          <button type="button" className={`${ui.btn} ${ui.btnSecondary}`} onClick={onClose}>
            {t('reminders.back')}
          </button>
          <button
            type="button"
            className={`${ui.btn} ${ui.btnPrimary}`}
            disabled={!(data?.canRemind || data?.canForce) || sendMutation.isPending}
            onClick={() => void send()}
          >
            {force
              ? t('reminders.preview.sendForced')
              : timing.later
                ? t('reminders.preview.schedule')
                : t('reminders.preview.send')}
          </button>
        </div>
      </div>
    </div>
  )
}

function BulkDialog({
  rows,
  month,
  onClose,
  onDone,
}: {
  rows: ReminderRow[]
  month: string
  onClose: () => void
  onDone: () => void
}) {
  const { t } = useTranslation()
  const errorMessage = useErrorMessage()
  const mutation = useBulkReminderMutation()
  const [result, setResult] = useState<ReminderBulkResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [timing, setTiming] = useState<SendTiming>(NOW)

  const run = async () => {
    setError(null)
    try {
      setResult(
        await mutation.mutateAsync({
          donorIds: rows.map((r) => r.donorId),
          month,
          delayMinutes: delayOf(timing),
        }),
      )
      onDone()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reminder-bulk-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.modalHead}>
          <span className={`${styles.modalIcon} ${styles.iconNavy}`}>
            <Icon name="users" size={18} />
          </span>
          <h3 id="reminder-bulk-title">{t('reminders.bulk.title')}</h3>
        </div>
        <div className={styles.modalBody}>
          {!result && (
            <>
              <p>{t('reminders.bulk.confirm', { count: rows.length })}</p>
              <p className={ui.cellSub}>{rows.map((r) => r.label).join(', ')}</p>
              <SendTimingFields value={timing} onChange={setTiming} />
            </>
          )}
          {result && (
            <>
              <p className={ui.cellMain}>
                {t('reminders.bulk.report', { sent: result.sent.length, skipped: result.skipped.length })}
              </p>
              {result.sent.some((s) => s.queued) && (
                <p className={ui.cellSub}>{t('reminders.bulk.queuedHint')}</p>
              )}
              {result.skipped.length > 0 && (
                <ul className={styles.skippedList}>
                  {result.skipped.map((s) => (
                    <li key={s.donorId}>
                      <b>{s.label}</b> — {s.reason}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {error && <span className={ui.error}>{error}</span>}
        </div>
        <div className={styles.modalFoot}>
          <button type="button" className={`${ui.btn} ${ui.btnSecondary}`} onClick={onClose}>
            {result ? t('reminders.close') : t('reminders.back')}
          </button>
          {!result && (
            <button
              type="button"
              className={`${ui.btn} ${ui.btnPrimary}`}
              disabled={mutation.isPending}
              onClick={() => void run()}
            >
              {mutation.isPending
                ? t('reminders.bulk.sending')
                : t('reminders.bulk.send', { count: rows.length })}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function CaseDialog({ row, month, onClose }: { row: ReminderRow; month: string; onClose: () => void }) {
  const { t } = useTranslation()
  const errorMessage = useErrorMessage()
  const { data, isLoading, isError } = useReminderCaseQuery(row.caseId)
  const closeMutation = useCloseReminderMutation()
  const ackMutation = useAcknowledgeReminderMutation()
  const resetMutation = useResetReminderMutation()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)

  const reset = async (caseId: number) => {
    setError(null)
    try {
      await resetMutation.mutateAsync(caseId)
      setConfirmReset(false)
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  const close = async () => {
    setError(null)
    try {
      await closeMutation.mutateAsync({ donorId: row.donorId, month, reason })
      setReason('')
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  const open = data && data.status !== 'REGLE' && data.status !== 'SANS_SUITE'

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div
        className={`${styles.modal} ${styles.modalWide}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reminder-case-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.modalHead}>
          <span className={`${styles.modalIcon} ${styles.iconNavy}`}>
            <Icon name="clock" size={18} />
          </span>
          <h3 id="reminder-case-title">{t('reminders.case.title', { name: row.label })}</h3>
        </div>
        <div className={styles.modalBody}>
          {isLoading && <div className={ui.skel} style={{ height: 160 }} />}
          {isError && <span className={ui.error}>{t('reminders.case.error')}</span>}
          {data && (
            <>
              <p>
                <span className={`${ui.pill} ${CASE_PILL[data.status] ?? ui.pillGrey}`}>
                  {t(`reminders.caseStatus.${data.status}`)}
                </span>{' '}
                {data.monthLabel}
                {data.status === 'PROMIS' && data.promisedDate
                  ? ` · ${t('reminders.promisedOn', { date: formatDate(data.promisedDate) })}`
                  : ''}
              </p>
              {data.needsAttention && (
                <div className={`${ui.banner} ${ui.bannerAmber}`} role="status">
                  <Icon name="alert" size={16} />
                  <div>
                    {data.status === 'DECLARE_NON_RETROUVE'
                      ? t('reminders.case.notFoundHint')
                      : t('reminders.case.toReadHint')}
                  </div>
                </div>
              )}
              <ol className={styles.timeline}>
                {data.reminders.map((r) => (
                  <li key={r.id}>
                    <div className={ui.cellMain}>
                      {t('reminders.case.reminder', { n: r.sequenceNo })}
                      {' · '}
                      {t(`reminders.trigger.${r.trigger}`)}
                      {r.sentBy ? ` · ${r.sentBy}` : ''}
                    </div>
                    <div className={ui.cellSub}>
                      {r.sentAt
                        ? t('reminders.case.sentAt', { date: formatDateTime(r.sentAt) })
                        : r.cancelledAt
                          ? t('reminders.case.cancelledAt', { date: formatDateTime(r.cancelledAt) })
                          : r.scheduledFor
                            ? t('reminders.scheduledFor', { date: formatDateTime(r.scheduledFor) })
                            : ''}
                    </div>
                    {r.deliveries.map((d, i) => (
                      <div key={i} className={ui.cellSub}>
                        {t(`reminders.channel.${d.channel}`)} {d.recipient} —{' '}
                        {t(`reminders.delivery.${d.status}`)}
                        {d.error ? ` (${d.error})` : ''}
                      </div>
                    ))}
                  </li>
                ))}
                {data.responses.map((r, i) => (
                  <li key={`r${i}`}>
                    <div className={ui.cellMain}>
                      {t(`reminders.response.${r.type}`)}
                      {' · '}
                      {t(`reminders.channel.${r.channel}`)}
                    </div>
                    <div className={ui.cellSub}>{formatDateTime(r.receivedAt)}</div>
                    {r.text && r.channel === 'WHATSAPP' && <div className={styles.quote}>« {r.text} »</div>}
                    {r.outcome && <div className={ui.cellSub}>{r.outcome}</div>}
                  </li>
                ))}
                {data.closedAt && (
                  <li>
                    <div className={ui.cellMain}>
                      {t('reminders.case.closed', { date: formatDateTime(data.closedAt) })}
                      {data.closedBy ? ` · ${data.closedBy}` : ''}
                    </div>
                    {data.closedReason && <div className={ui.cellSub}>{data.closedReason}</div>}
                    {data.contributionId && (
                      <a className={styles.caseLink} href={`/contributions/${data.contributionId}`}>
                        {t('reminders.case.contribution', { id: data.contributionId })}
                      </a>
                    )}
                  </li>
                )}
              </ol>
              {confirmReset && (
                <div className={`${ui.banner} ${ui.bannerAmber}`} role="alert">
                  <Icon name="alert" size={16} />
                  <div>{t('reminders.case.resetConfirm')}</div>
                </div>
              )}
              {open && !confirmReset && (
                <label className={ui.field}>
                  {t('reminders.case.closeLabel')}
                  <textarea
                    rows={2}
                    value={reason}
                    maxLength={300}
                    placeholder={t('reminders.case.closePlaceholder')}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
              )}
            </>
          )}
          {error && <span className={ui.error}>{error}</span>}
        </div>
        <div className={styles.modalFoot}>
          <button
            type="button"
            className={`${ui.btn} ${ui.btnSecondary}`}
            onClick={confirmReset ? () => setConfirmReset(false) : onClose}
          >
            {confirmReset ? t('reminders.back') : t('reminders.close')}
          </button>
          {data?.needsAttention && !confirmReset && (
            <button
              type="button"
              className={`${ui.btn} ${ui.btnPrimary}`}
              disabled={ackMutation.isPending}
              onClick={() => void ackMutation.mutateAsync(data.id).catch((e) => setError(errorMessage(e)))}
            >
              {t('reminders.case.markRead')}
            </button>
          )}
          {data && data.status !== 'REGLE' && (
            <button
              type="button"
              className={`${ui.btn} ${confirmReset ? ui.btnDanger : ui.btnSecondary}`}
              disabled={resetMutation.isPending}
              onClick={() => (confirmReset ? void reset(data.id) : setConfirmReset(true))}
            >
              {confirmReset ? t('reminders.case.resetConfirmAction') : t('reminders.case.reset')}
            </button>
          )}
          {open && !confirmReset && (
            <button
              type="button"
              className={`${ui.btn} ${ui.btnDanger}`}
              disabled={!reason.trim() || closeMutation.isPending}
              onClick={() => void close()}
            >
              {t('reminders.case.closeAction')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
