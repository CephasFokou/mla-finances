import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'

import { PersonPicker } from '../../components/ledger/PersonPicker'
import { StepFooter, StepHeader, useFormSteps } from '../../components/ui/FormSteps'
import { Icon } from '../../components/ui/Icon'
import { InfoTip } from '../../components/ui/InfoTip'
import ui from '../../components/ui/ui.module.scss'
import { useActivitiesQuery } from '../../features/ledger/hooks'
import { OUTFLOW_NATURES, type MovementNature } from '../../features/ledger/types'
import { useCategoriesQuery, usePaymentChannelsQuery } from '../../features/reference-data/hooks'
import { useCreateWithdrawalMutation, useWithdrawableProjectsQuery } from '../../features/withdrawals/hooks'
import { ApiError } from '../../lib/apiClient'
import { formatFcfa } from '../../lib/format'
import { useHasPermission } from '../../store/authStore'
import styles from './WithdrawalFormPage.module.scss'

const today = new Date().toISOString().slice(0, 10)

const schema = z
  .object({
    mode: z.enum(['request', 'record']),
    envelopeType: z.enum(['project', 'category']),
    projectId: z.string().optional(),
    categoryId: z.string().optional(),
    nature: z.string().min(1),
    amount: z
      .string()
      .min(1)
      .refine((v) => Number(v) > 0, { message: 'Le montant doit être supérieur à 0' }),
    reason: z.string().min(1, 'Le motif est requis'),
    personId: z.string().optional(),
    paymentChannelId: z.string().optional(),
    activityId: z.string().optional(),
    operationDate: z.string().optional(),
    remark: z.string().optional(),
  })
  .refine((v) => (v.envelopeType === 'project' ? !!v.projectId : !!v.categoryId), {
    message: "Choisissez d'où sort l'argent",
    path: ['projectId'],
  })
  .refine((v) => v.mode === 'request' || (!!v.operationDate && v.operationDate <= today), {
    message: 'Indiquez la date de la sortie (pas dans le futur)',
    path: ['operationDate'],
  })

type FormValues = z.infer<typeof schema>

/**
 * Sortie d'argent sur la caisse du MLA ou une collecte. Deux modes : une demande qui suit le
 * workflow (validation puis décaissement), ou — pour qui peut à la fois demander et valider — une
 * sortie déjà effectuée, enregistrée directement comme décaissée à sa date réelle (cahier de caisse).
 */
export function WithdrawalFormPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { data: projects } = useWithdrawableProjectsQuery()
  const { data: categories } = useCategoriesQuery()
  const { data: channels } = usePaymentChannelsQuery()
  const { data: activities } = useActivitiesQuery()
  const createMutation = useCreateWithdrawalMutation()
  const canRecord = useHasPermission('MANAGE_WITHDRAWALS', 'VALIDATE_WITHDRAWALS')
  const [submitError, setSubmitError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    trigger,
    getValues,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { mode: 'request', envelopeType: 'category', nature: 'EXPENSE', operationDate: today },
  })

  const envelopeType = watch('envelopeType')
  const mode = watch('mode')
  const categoryId = watch('categoryId')

  // La caisse principale est l'enveloppe par défaut d'une dépense courante.
  const mainFund = categories?.find((c) => c.mainFund)
  useEffect(() => {
    if (mainFund && !categoryId) setValue('categoryId', String(mainFund.id))
  }, [mainFund, categoryId, setValue])
  useEffect(() => {
    if (canRecord) setValue('mode', 'record')
  }, [canRecord, setValue])

  // Sur téléphone : 4 étapes. Les règles croisées du schéma (collecte choisie, date) ne tournent
  // qu'une fois tout le formulaire rempli : on les vérifie donc aussi à la main, étape par étape.
  const steps = useFormSteps<keyof FormValues>(
    [
      {
        title: t('withdrawals.form.steps.what'),
        fields: ['mode', 'envelopeType', 'projectId', 'categoryId'],
      },
      { title: t('withdrawals.form.steps.amount'), fields: ['amount', 'operationDate'] },
      { title: t('withdrawals.form.steps.why'), fields: ['reason', 'nature', 'personId'] },
      { title: t('withdrawals.form.steps.check'), fields: ['paymentChannelId', 'activityId', 'remark'] },
    ],
    async (fields) => {
      if (!(await trigger(fields))) return false
      const v = getValues()
      if (fields.includes('projectId') && (v.envelopeType === 'project' ? !v.projectId : !v.categoryId)) {
        setError('projectId', { message: "Choisissez d'où sort l'argent" })
        return false
      }
      if (
        fields.includes('operationDate') &&
        v.mode === 'record' &&
        (!v.operationDate || v.operationDate > today)
      ) {
        setError('operationDate', { message: 'Indiquez la date de la sortie (pas dans le futur)' })
        return false
      }
      return true
    },
  )

  const submitValues = handleSubmit(
    async (values) => {
      setSubmitError(null)
      try {
        const created = await createMutation.mutateAsync({
          projectId: values.envelopeType === 'project' ? Number(values.projectId) : undefined,
          categoryId: values.envelopeType === 'category' ? Number(values.categoryId) : undefined,
          amount: Number(values.amount),
          reason: values.reason,
          nature: values.nature as MovementNature,
          personId: values.personId ? Number(values.personId) : undefined,
          paymentChannelId: values.paymentChannelId ? Number(values.paymentChannelId) : undefined,
          activityId:
            values.envelopeType === 'category' && values.activityId ? Number(values.activityId) : undefined,
          operationDate: values.mode === 'record' ? values.operationDate : undefined,
          remark: values.remark || undefined,
        })
        navigate(`/withdrawals/${created.id}`)
      } catch (error) {
        setSubmitError(error instanceof ApiError ? error.message : t('withdrawals.form.genericError'))
      }
    },
    (invalid) => steps.goToError(Object.keys(invalid)),
  )

  // Sur téléphone, « Entrée » au clavier avant la dernière étape passe à l'étape suivante.
  const onSubmit = (event: React.FormEvent) => {
    if (steps.isPhone && !steps.last) {
      event.preventDefault()
      void steps.next()
      return
    }
    void submitValues(event)
  }

  const segButton = (active: boolean, onClick: () => void, label: string) => (
    <button
      type="button"
      className={active ? ui.segActive : undefined}
      aria-pressed={active}
      onClick={onClick}
    >
      {label}
    </button>
  )

  return (
    <section>
      <Link to="/withdrawals" className={ui.backLink}>
        <Icon name="arrowLeft" size={15} />
        {t('withdrawals.detail.back')}
      </Link>
      <header className={ui.pageHead}>
        <div>
          <h1>{t('withdrawals.form.title')}</h1>
          <p>{t('withdrawals.form.subtitle')}</p>
        </div>
      </header>

      <form className={`${ui.card} ${styles.form}`} onSubmit={onSubmit} noValidate>
        <StepHeader steps={steps} />
        <div className={ui.formGrid}>
          {steps.shows(0) && canRecord && (
            <div className={`${ui.field} ${ui.span2}`}>
              <span>
                {t('withdrawals.form.mode')}
                <InfoTip label={t('withdrawals.form.helpLabel')}>{t('withdrawals.form.modeHelp')}</InfoTip>
              </span>
              <div className={ui.seg} role="group" aria-label={t('withdrawals.form.mode')}>
                {segButton(
                  mode === 'record',
                  () => setValue('mode', 'record'),
                  t('withdrawals.form.modeRecord'),
                )}
                {segButton(
                  mode === 'request',
                  () => setValue('mode', 'request'),
                  t('withdrawals.form.modeRequest'),
                )}
              </div>
            </div>
          )}

          {steps.shows(0) && (
            <div className={`${ui.field} ${ui.span2}`}>
              <span>
                {t('withdrawals.form.envelope')}
                <InfoTip label={t('withdrawals.form.helpLabel')}>
                  {t('withdrawals.form.envelopeHelp')}
                </InfoTip>
              </span>
              <div className={ui.seg} role="group" aria-label={t('withdrawals.form.envelope')}>
                {segButton(
                  envelopeType === 'category',
                  () => setValue('envelopeType', 'category'),
                  t('withdrawals.form.envelopeMainFund'),
                )}
                {segButton(
                  envelopeType === 'project',
                  () => setValue('envelopeType', 'project'),
                  t('withdrawals.form.envelopeCollection'),
                )}
              </div>
            </div>
          )}

          {steps.shows(0) && envelopeType === 'project' && (
            <label className={`${ui.field} ${ui.span2}`}>
              <span>
                {t('withdrawals.form.collection')}
                <InfoTip label={t('withdrawals.form.helpLabel')}>
                  {t('withdrawals.form.collectionHelp')}
                </InfoTip>
              </span>
              <select {...register('projectId')}>
                <option value="">{t('withdrawals.form.selectPlaceholder')}</option>
                {/* Ouvertes, puis clôturées avec un reste : ordre et filtre viennent du serveur, qui
                    plafonne aussi la sortie sur une clôturée à ce reste. */}
                {projects?.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.status === 'COMPLETED'
                      ? t('withdrawals.form.closedProjectOption', {
                          name: project.name,
                          amount: formatFcfa(project.remainingBalance ?? 0),
                        })
                      : project.name}
                  </option>
                ))}
              </select>
              {errors.projectId && <span className={ui.error}>{errors.projectId.message}</span>}
            </label>
          )}

          {/* Une seule caisse en pratique (Caisse MLA, choisie d'office) : le choix n'apparaît que s'il y en a plusieurs. */}
          {steps.shows(0) && envelopeType === 'category' && (categories?.length ?? 0) > 1 && (
            <label className={`${ui.field} ${ui.span2}`}>
              {t('withdrawals.form.category')}
              <select {...register('categoryId')}>
                <option value="">{t('withdrawals.form.selectPlaceholder')}</option>
                {categories?.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              {errors.projectId && <span className={ui.error}>{errors.projectId.message}</span>}
            </label>
          )}

          {steps.shows(1) && (
            <label className={ui.field}>
              {t('withdrawals.form.amount')}
              <input type="number" inputMode="decimal" min="0" step="1" {...register('amount')} />
              {errors.amount && <span className={ui.error}>{t('withdrawals.form.amountError')}</span>}
            </label>
          )}

          {steps.shows(1) &&
            (mode === 'record' ? (
              <label className={ui.field}>
                <span>
                  {t('withdrawals.form.operationDate')}
                  <InfoTip label={t('withdrawals.form.helpLabel')}>
                    {t('withdrawals.form.operationDateHelp')}
                  </InfoTip>
                </span>
                <input type="date" max={today} {...register('operationDate')} />
                {errors.operationDate && <span className={ui.error}>{errors.operationDate.message}</span>}
              </label>
            ) : (
              <span />
            ))}

          {steps.shows(2) && (
            <>
              <label className={`${ui.field} ${ui.span2}`}>
                <span>
                  {t('withdrawals.form.reason')}
                  <InfoTip label={t('withdrawals.form.helpLabel')}>
                    {t('withdrawals.form.reasonHelp')}
                  </InfoTip>
                </span>
                <textarea
                  rows={2}
                  placeholder={t('withdrawals.form.reasonPlaceholder')}
                  {...register('reason')}
                />
                {errors.reason && <span className={ui.error}>{t('withdrawals.form.reasonError')}</span>}
              </label>

              <label className={ui.field}>
                <span>
                  {t('withdrawals.form.nature')}
                  <InfoTip label={t('withdrawals.form.helpLabel')}>
                    <span className={styles.helpList}>
                      {OUTFLOW_NATURES.map((n) => (
                        <span key={n}>
                          <strong>{t(`nature.${n}`)}</strong> : {t(`withdrawals.form.natureHelp.${n}`)}
                        </span>
                      ))}
                    </span>
                  </InfoTip>
                </span>
                <select {...register('nature')}>
                  {OUTFLOW_NATURES.map((n) => (
                    <option key={n} value={n}>
                      {t(`nature.${n}`)}
                    </option>
                  ))}
                </select>
              </label>

              <div className={ui.field}>
                <span>
                  {t('withdrawals.form.person')}
                  <InfoTip label={t('withdrawals.form.helpLabel')}>
                    {t('withdrawals.form.personHelp')}
                  </InfoTip>
                </span>
                <PersonPicker
                  label={t('withdrawals.form.person')}
                  registration={register('personId')}
                  emptyLabel={t('withdrawals.form.noPerson')}
                />
              </div>
            </>
          )}
        </div>

        {steps.shows(3) && (
          <>
            <details className={styles.more} open={steps.isPhone || undefined}>
              <summary>{t('withdrawals.form.moreDetails')}</summary>
              <div className={ui.formGrid}>
                <label className={ui.field}>
                  <span>
                    {t('withdrawals.form.channel')}
                    <InfoTip label={t('withdrawals.form.helpLabel')}>
                      {t('withdrawals.form.channelHelp')}
                    </InfoTip>
                  </span>
                  <select {...register('paymentChannelId')}>
                    <option value="">{t('withdrawals.form.noChannel')}</option>
                    {channels?.map((channel) => (
                      <option key={channel.id} value={channel.id}>
                        {channel.label}
                      </option>
                    ))}
                  </select>
                </label>

                {envelopeType === 'category' && (
                  <label className={ui.field}>
                    <span>
                      {t('withdrawals.form.activity')}
                      <InfoTip label={t('withdrawals.form.helpLabel')}>
                        {t('withdrawals.form.activityHelp')}
                      </InfoTip>
                    </span>
                    <select {...register('activityId')}>
                      <option value="">{t('ledger.noActivity')}</option>
                      {activities?.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className={`${ui.field} ${ui.span2}`}>
                  <span>
                    {t('withdrawals.form.remark')}
                    <InfoTip label={t('withdrawals.form.helpLabel')}>
                      {t('withdrawals.form.remarkHelp')}
                    </InfoTip>
                  </span>
                  <input placeholder={t('ledger.remarkPlaceholder')} {...register('remark')} />
                </label>
              </div>
            </details>

            <div className={`${ui.banner} ${ui.bannerNavy}`}>
              <Icon name="clock" size={17} />
              <div>
                {mode === 'record'
                  ? t('withdrawals.form.recordNotice')
                  : t('withdrawals.form.workflowNotice')}
              </div>
            </div>
          </>
        )}

        {submitError && (
          <div className={`${ui.banner} ${ui.bannerRed}`} role="alert">
            <Icon name="alert" size={17} />
            <div>{submitError}</div>
          </div>
        )}

        <StepFooter
          steps={steps}
          cancel={
            <Link to="/withdrawals" className={`${ui.btn} ${ui.btnSecondary}`}>
              {t('withdrawals.form.cancel')}
            </Link>
          }
          submit={
            <button type="submit" className={`${ui.btn} ${ui.btnPrimary}`} disabled={isSubmitting}>
              {mode === 'record' ? t('withdrawals.form.submitRecord') : t('withdrawals.form.submit')}
            </button>
          }
        />

        <div className={`${ui.actions} ${styles.formActions} ${ui.phoneHidden}`}>
          <Link to="/withdrawals" className={`${ui.btn} ${ui.btnSecondary}`}>
            {t('withdrawals.form.cancel')}
          </Link>
          <button type="submit" className={`${ui.btn} ${ui.btnPrimary}`} disabled={isSubmitting}>
            {mode === 'record' ? t('withdrawals.form.submitRecord') : t('withdrawals.form.submit')}
          </button>
        </div>
      </form>
    </section>
  )
}
