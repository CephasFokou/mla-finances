import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

import { FilterBar, FilterField, FilterTabs } from '../../components/ui/FilterBar'
import { Icon } from '../../components/ui/Icon'
import { MobileCards } from '../../components/ui/MobileCards'
import ui from '../../components/ui/ui.module.scss'
import { OUTFLOW_NATURES, type MovementNature } from '../../features/ledger/types'
import { withdrawalsApi } from '../../features/withdrawals/api'
import { useMobileMoneyBalanceQuery, useWithdrawalsQuery } from '../../features/withdrawals/hooks'
import type { WithdrawalFilters, WithdrawalStatus } from '../../features/withdrawals/types'
import { useCategoriesQuery, useProjectsQuery } from '../../features/reference-data/hooks'
import { downloadTextFile } from '../../lib/download'
import { formatDate, formatFcfa, personLabel } from '../../lib/format'
import { useHasPermission } from '../../store/authStore'
import { MobileMoneyBalanceCard, PayoutStatusPill } from './WithdrawalPayout'
import { SelfApprovedPill, WithdrawalStatusPill } from './WithdrawalStatusPill'
import styles from './WithdrawalsListPage.module.scss'

const PAGE_SIZE = 20
// États toujours visibles en bascule ; les autres (refusée, annulée) sont dans le panneau.
const MAIN_STATUSES: WithdrawalStatus[] = ['PENDING', 'APPROVED', 'PROCESSED']
const OTHER_STATUSES: WithdrawalStatus[] = ['REJECTED', 'CANCELLED']

// Le sélecteur « Enveloppe » fusionne projets et catégories : la valeur encode le type ("p:12" / "c:3").
function parseEnvelope(value: string): Pick<WithdrawalFilters, 'projectId' | 'categoryId'> {
  if (value.startsWith('p:')) return { projectId: Number(value.slice(2)) }
  if (value.startsWith('c:')) return { categoryId: Number(value.slice(2)) }
  return {}
}

export function WithdrawalsListPage() {
  const { t } = useTranslation()
  const [page, setPage] = useState(0)
  const [envelope, setEnvelope] = useState('')
  const [status, setStatus] = useState('')
  const [nature, setNature] = useState('')
  const [selfApproved, setSelfApproved] = useState(false)
  const canTransfer = useHasPermission('MANAGE_WITHDRAWALS', 'VALIDATE_WITHDRAWALS')
  const canCreate = useHasPermission('MANAGE_WITHDRAWALS')

  const activeFilters: WithdrawalFilters = {
    ...parseEnvelope(envelope),
    status: (status || undefined) as WithdrawalStatus | undefined,
    nature: (nature || undefined) as MovementNature | undefined,
    selfApproved: selfApproved || undefined,
  }
  const { data, isLoading, isError, isFetching } = useWithdrawalsQuery({
    ...activeFilters,
    page,
    size: PAGE_SIZE,
    sort: 'requestedAt,desc',
  })
  const { data: projects } = useProjectsQuery()
  const { data: categories } = useCategoriesQuery()
  const { data: mobileMoneyBalance } = useMobileMoneyBalanceQuery()

  const hasFilters = !!(envelope || status || nature || selfApproved)

  const setFilter = (setter: (value: string) => void) => (value: string) => {
    setPage(0)
    setter(value)
  }

  const resetFilters = () => {
    setPage(0)
    setEnvelope('')
    setStatus('')
    setNature('')
    setSelfApproved(false)
  }

  const handleExport = async () => {
    const csv = await withdrawalsApi.exportCsv(activeFilters)
    downloadTextFile('retraits.csv', csv)
  }

  return (
    <section>
      <header className={ui.pageHead}>
        <div>
          <h1>{t('withdrawals.title')}</h1>
          {data && <p>{t('withdrawals.count', { count: data.totalElements })}</p>}
        </div>
        <div className={ui.actions}>
          <button
            type="button"
            className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
            onClick={() => void handleExport()}
          >
            <Icon name="download" size={14} />
            {t('contributions.export')}
          </button>
          {canTransfer && (
            <Link to="/transfers/new" className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}>
              <Icon name="swap" size={14} />
              {t('transfers.new')}
            </Link>
          )}
          {canCreate && (
            <Link
              to="/withdrawals/new"
              className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm} ${ui.desktopOnly}`}
            >
              <Icon name="plus" strokeWidth={2.4} />
              {t('withdrawals.new')}
            </Link>
          )}
        </div>
      </header>

      {mobileMoneyBalance && <MobileMoneyBalanceCard balance={mobileMoneyBalance} />}

      <FilterBar
        primary={
          <FilterTabs<string>
            label={t('withdrawals.filters.status')}
            value={status}
            onChange={setFilter(setStatus)}
            options={['', ...MAIN_STATUSES].map((s) => ({
              value: s,
              label: s ? t(`withdrawals.status.${s}`) : t('withdrawals.filters.allFeminine'),
            }))}
          />
        }
        activeCount={[envelope, nature, selfApproved].filter(Boolean).length}
        onReset={resetFilters}
      >
        <FilterField label={t('withdrawals.filters.envelope')}>
          <select value={envelope} onChange={(e) => setFilter(setEnvelope)(e.target.value)}>
            <option value="">{t('withdrawals.filters.all')}</option>
            {!!categories?.length && (
              <optgroup label={t('withdrawals.filters.categories')}>
                {categories.map((category) => (
                  <option key={category.id} value={`c:${category.id}`}>
                    {category.name}
                  </option>
                ))}
              </optgroup>
            )}
            {!!projects?.length && (
              <optgroup label={t('withdrawals.filters.projects')}>
                {projects.map((project) => (
                  <option key={project.id} value={`p:${project.id}`}>
                    {project.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </FilterField>
        <FilterField label={t('ledger.nature')}>
          <select value={nature} onChange={(e) => setFilter(setNature)(e.target.value)}>
            <option value="">{t('withdrawals.filters.all')}</option>
            {[...OUTFLOW_NATURES, 'TRANSFER' as const].map((n) => (
              <option key={n} value={n}>
                {t(`nature.${n}`)}
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label={t('withdrawals.filters.otherStatus')}>
          <select
            value={(OTHER_STATUSES as string[]).includes(status) ? status : ''}
            onChange={(e) => setFilter(setStatus)(e.target.value)}
          >
            <option value="">—</option>
            {OTHER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`withdrawals.status.${s}`)}
              </option>
            ))}
          </select>
        </FilterField>
        <label className={ui.checkRow}>
          <input
            type="checkbox"
            checked={selfApproved}
            onChange={(e) => {
              setPage(0)
              setSelfApproved(e.target.checked)
            }}
          />
          {t('withdrawals.filters.selfApproved')}
        </label>
      </FilterBar>

      <div className={`${ui.card} ${ui.cardFlush}`}>
        {isLoading && (
          <div className={styles.skeletons} role="status" aria-label={t('withdrawals.loading')}>
            {[100, 100, 92, 96, 88].map((width, index) => (
              <div key={index} className={ui.skel} style={{ width: `${width}%` }} />
            ))}
          </div>
        )}

        {isError && (
          <div className={ui.emptyState}>
            <div className={ui.emptyIcon}>
              <Icon name="alert" size={24} />
            </div>
            <h4>{t('withdrawals.error')}</h4>
          </div>
        )}

        {!isLoading && !isError && data?.content.length === 0 && (
          <div className={ui.emptyState}>
            <div className={ui.emptyIcon}>
              <Icon name="out" size={24} />
            </div>
            <h4>{t('withdrawals.empty')}</h4>
            <p>{t('withdrawals.emptyHint')}</p>
            {hasFilters && (
              <button
                type="button"
                className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                onClick={resetFilters}
              >
                {t('withdrawals.filters.reset')}
              </button>
            )}
          </div>
        )}

        {!isLoading && !isError && data && data.content.length > 0 && (
          <MobileCards
            items={data.content.map((w) => ({
              key: w.id,
              to: `/withdrawals/${w.id}`,
              icon: 'arrowUp',
              tone: 'out',
              title: w.reason,
              subtitle: `${formatDate(w.operationDate ?? w.requestedAt)} · ${w.project?.name ?? w.category?.name ?? '—'}`,
              badge: w.status !== 'PROCESSED' ? <WithdrawalStatusPill status={w.status} /> : undefined,
              amount: `−${formatFcfa(w.amount)}`,
            }))}
          />
        )}

        {!isLoading && !isError && data && data.content.length > 0 && (
          <div className={`${ui.tableWrap} ${ui.phoneHidden}`}>
            <table className={ui.table}>
              <thead>
                <tr>
                  <th>{t('withdrawals.columns.envelope')}</th>
                  <th>{t('withdrawals.columns.reason')}</th>
                  <th>{t('withdrawals.columns.status')}</th>
                  <th>{t('withdrawals.columns.date')}</th>
                  <th className={ui.num}>{t('withdrawals.columns.amount')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.content.map((withdrawal) => (
                  <tr key={withdrawal.id}>
                    <td>
                      <div className={ui.cellMain}>
                        {withdrawal.project?.name ?? withdrawal.category?.name ?? '—'}
                      </div>
                      <div className={ui.cellSub}>
                        {withdrawal.project
                          ? t('withdrawals.envelopeType.project')
                          : t('withdrawals.envelopeType.category')}
                      </div>
                    </td>
                    <td>
                      <div className={ui.cellMain}>{t(`nature.${withdrawal.nature}`)}</div>
                      <div className={ui.cellSub}>
                        {withdrawal.person ? `${personLabel(withdrawal.person)} · ` : ''}
                        {withdrawal.reason}
                      </div>
                    </td>
                    <td>
                      <div className={styles.statusCell}>
                        <WithdrawalStatusPill status={withdrawal.status} />
                        {withdrawal.selfApproved && <SelfApprovedPill />}
                        {withdrawal.payoutStatus && (
                          <span title={t('withdrawals.payout.title')}>
                            <PayoutStatusPill status={withdrawal.payoutStatus} />
                          </span>
                        )}
                      </div>
                    </td>
                    <td>{formatDate(withdrawal.operationDate ?? withdrawal.requestedAt)}</td>
                    <td className={`${ui.num} ${ui.cellMain}`}>{formatFcfa(withdrawal.amount)}</td>
                    <td>
                      <Link
                        to={`/withdrawals/${withdrawal.id}`}
                        className={ui.iconBtn}
                        aria-label={t('withdrawals.viewAction')}
                        title={t('withdrawals.viewAction')}
                      >
                        <Icon name="eye" size={14} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {data && data.totalPages > 1 && (
        <div className={styles.pagination}>
          <button
            type="button"
            className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
            disabled={page === 0 || isFetching}
            onClick={() => setPage((p) => p - 1)}
          >
            {t('withdrawals.pagination.previous')}
          </button>
          <span>{t('withdrawals.pagination.pageInfo', { page: page + 1, total: data.totalPages })}</span>
          <button
            type="button"
            className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
            disabled={page + 1 >= data.totalPages || isFetching}
            onClick={() => setPage((p) => p + 1)}
          >
            {t('withdrawals.pagination.next')}
          </button>
        </div>
      )}
    </section>
  )
}
