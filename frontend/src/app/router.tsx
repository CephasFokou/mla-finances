import { createBrowserRouter } from 'react-router-dom'

import { AppLayout } from '../components/layout/AppLayout'
import { LoginPage } from '../pages/login/LoginPage'
import { ActivateAccountPage } from '../pages/auth/ActivateAccountPage'
import { ForgotPasswordPage } from '../pages/auth/ForgotPasswordPage'
import { ResetPasswordPage } from '../pages/auth/ResetPasswordPage'
import { SessionExpiredPage } from '../pages/auth/SessionExpiredPage'
import { UnauthorizedPage } from '../pages/auth/UnauthorizedPage'
import { ActivityPage } from '../pages/dashboard/ActivityPage'
import { DashboardPage } from '../pages/dashboard/DashboardPage'
import { CashPage, MovementsPage } from '../pages/dashboard/DashboardSubPages'
import { ContributionsListPage } from '../pages/contributions/ContributionsListPage'
import { ContributionFormPage } from '../pages/contributions/ContributionFormPage'
import { ContributionDetailPage } from '../pages/contributions/ContributionDetailPage'
import { ProjectsListPage } from '../pages/projects/ProjectsListPage'
import { ProjectFormPage } from '../pages/projects/ProjectFormPage'
import { ProjectDetailPage } from '../pages/projects/ProjectDetailPage'
import { WithdrawalsListPage } from '../pages/withdrawals/WithdrawalsListPage'
import { WithdrawalFormPage } from '../pages/withdrawals/WithdrawalFormPage'
import { WithdrawalDetailPage } from '../pages/withdrawals/WithdrawalDetailPage'
import { ReportsPage } from '../pages/reports/ReportsPage'
import { AdministrationPage } from '../pages/administration/AdministrationPage'
import { UserInvitePage } from '../pages/administration/UserInvitePage'
import { MediaPage } from '../pages/media/MediaPage'
import { MyHistoryPage } from '../pages/me/MyHistoryPage'
import { NewBannerPage } from '../pages/media/NewBannerPage'
import { BannerOrderPage } from '../pages/media/BannerOrderPage'
import { NewVisualPage } from '../pages/media/NewVisualPage'
import { PaymentTransactionsPage } from '../pages/payment-transactions/PaymentTransactionsPage'
import { MembersPage } from '../pages/members/MembersPage'
import { TransferFormPage } from '../pages/transfers/TransferFormPage'
import { RemindersPage } from '../pages/reminders/RemindersPage'
import { RequireAuth, RequirePermission, RequireSection } from './guards'

// Squelette de routage : un module = un dossier sous src/pages. RG-18 : tout l'arbre back-office est
// protégé par RequireAuth ; chaque section l'est en plus par RequireSection (même règle que le menu,
// app/access.ts) et chaque page de création par RequirePermission. La protection réelle reste
// @PreAuthorize côté backend.
export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/activate', element: <ActivateAccountPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/session-expired', element: <SessionExpiredPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        path: '/',
        element: <AppLayout />,
        children: [
          {
            index: true,
            element: (
              <RequireSection section="dashboard">
                <DashboardPage />
              </RequireSection>
            ),
          },
          {
            path: 'accueil/caisses',
            element: (
              <RequireSection section="dashboard">
                <CashPage />
              </RequireSection>
            ),
          },
          {
            path: 'accueil/activite',
            element: (
              <RequireSection section="dashboard">
                <ActivityPage />
              </RequireSection>
            ),
          },
          {
            path: 'accueil/mouvements',
            element: (
              <RequireSection section="dashboard">
                <MovementsPage />
              </RequireSection>
            ),
          },
          {
            path: 'contributions',
            element: (
              <RequireSection section="contributions">
                <ContributionsListPage />
              </RequireSection>
            ),
          },
          {
            path: 'contributions/new',
            element: (
              <RequirePermission permission="MANAGE_CONTRIBUTIONS">
                <ContributionFormPage />
              </RequirePermission>
            ),
          },
          {
            path: 'contributions/:id',
            element: (
              <RequireSection section="contributions">
                <ContributionDetailPage />
              </RequireSection>
            ),
          },
          {
            path: 'projects',
            element: (
              <RequireSection section="projects">
                <ProjectsListPage />
              </RequireSection>
            ),
          },
          {
            path: 'projects/new',
            element: (
              <RequirePermission permission="MANAGE_PROJECTS">
                <ProjectFormPage />
              </RequirePermission>
            ),
          },
          {
            path: 'projects/:id',
            element: (
              <RequireSection section="projects">
                <ProjectDetailPage />
              </RequireSection>
            ),
          },
          {
            path: 'withdrawals',
            element: (
              <RequireSection section="withdrawals">
                <WithdrawalsListPage />
              </RequireSection>
            ),
          },
          {
            path: 'withdrawals/new',
            element: (
              <RequirePermission permission="MANAGE_WITHDRAWALS">
                <WithdrawalFormPage />
              </RequirePermission>
            ),
          },
          {
            path: 'withdrawals/:id',
            element: (
              <RequireSection section="withdrawals">
                <WithdrawalDetailPage />
              </RequireSection>
            ),
          },
          {
            path: 'transfers/new',
            element: (
              <RequirePermission permission="VALIDATE_WITHDRAWALS">
                <RequirePermission permission="MANAGE_WITHDRAWALS">
                  <TransferFormPage />
                </RequirePermission>
              </RequirePermission>
            ),
          },
          {
            path: 'members',
            element: (
              <RequireSection section="members">
                <MembersPage />
              </RequireSection>
            ),
          },
          {
            path: 'reminders',
            element: (
              <RequirePermission permission="SEND_REMINDERS">
                <RemindersPage />
              </RequirePermission>
            ),
          },
          {
            path: 'reports',
            element: (
              <RequireSection section="reports">
                <ReportsPage />
              </RequireSection>
            ),
          },
          {
            path: 'payment-transactions',
            element: (
              <RequireSection section="paymentTransactions">
                <PaymentTransactionsPage />
              </RequireSection>
            ),
          },
          {
            path: 'administration',
            element: (
              <RequirePermission permission="MANAGE_USERS">
                <AdministrationPage />
              </RequirePermission>
            ),
          },
          {
            path: 'administration/users/new',
            element: (
              <RequirePermission permission="MANAGE_USERS">
                <UserInvitePage />
              </RequirePermission>
            ),
          },
          {
            path: 'media',
            element: (
              <RequirePermission permission="MANAGE_MEDIA">
                <MediaPage />
              </RequirePermission>
            ),
          },
          {
            path: 'media/banners/new',
            element: (
              <RequirePermission permission="MANAGE_MEDIA">
                <NewBannerPage />
              </RequirePermission>
            ),
          },
          {
            path: 'media/banners/order',
            element: (
              <RequirePermission permission="MANAGE_MEDIA">
                <BannerOrderPage />
              </RequirePermission>
            ),
          },
          {
            path: 'media/visuals/new',
            element: (
              <RequirePermission permission="MANAGE_MEDIA">
                <NewVisualPage />
              </RequirePermission>
            ),
          },
          {
            path: 'mon-espace',
            element: (
              <RequireSection section="myHistory">
                <MyHistoryPage />
              </RequireSection>
            ),
          },
          { path: 'unauthorized', element: <UnauthorizedPage /> },
        ],
      },
    ],
  },
])
