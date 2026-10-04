import { createBrowserRouter, Navigate } from 'react-router-dom';
import { RequireAuth, RequireFreshPassword, RequireRole } from './guards';
import { ROLE } from '@/shared/constants/roles';
import { AdminLayout } from '@/layouts/AdminLayout';
import { PublicLayout } from '@/layouts/PublicLayout';
import { UserLayout } from '@/layouts/UserLayout';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { RegisterPage } from '@/features/auth/pages/RegisterPage';
import { VerifyEmailPage } from '@/features/auth/pages/VerifyEmailPage';
import { PublicEventDetailPage } from '@/features/public/pages/PublicEventDetailPage';
import { PublicEventsPage } from '@/features/public/pages/PublicEventsPage';
import { ChangePasswordPage } from '@/features/auth/pages/ChangePasswordPage';
import { ChangePasswordRedirect } from '@/features/auth/pages/ChangePasswordRedirect';
import { EventAdminPage } from '@/features/admin/pages/EventAdminPage';
import { UserAdminPage } from '@/features/admin/pages/UserAdminPage';
import { FaceProfileAdminPage } from '@/features/admin/pages/FaceProfileAdminPage';
import { AuditLogPage } from '@/features/admin/pages/AuditLogPage';
import { OverviewPage } from '@/features/admin/pages/OverviewPage';
import { ForbiddenPage } from '@/shared/components/ForbiddenPage';
import { NotFoundPage } from '@/shared/components/NotFoundPage';
import { StyleguidePage } from '@/features/dev/pages/StyleguidePage';
import { EventDetailPage } from '@/features/organizer/pages/EventDetailPage';
import { EventFormPage } from '@/features/organizer/pages/EventFormPage';
import { MyEventsPage } from '@/features/organizer/pages/MyEventsPage';
import { RecognitionPage } from '@/features/organizer/pages/RecognitionPage';
import { ReviewSessionPage } from '@/features/organizer/pages/ReviewSessionPage';
import { ReportPage } from '@/features/organizer/pages/ReportPage';
import { ParticipantHomePage } from '@/features/participant/pages/ParticipantHomePage';
import { HistoryPage } from '@/features/participant/pages/HistoryPage';
import { SessionDetailPage } from '@/features/participant/pages/SessionDetailPage';

// Chi ton tai o moi truong dev. Vite loai bo nhanh nay khoi ban build production.
const devRoutes = import.meta.env.DEV
  ? [{ path: '/dev/styleguide', element: <StyleguidePage /> }]
  : [];

export const router = createBrowserRouter([
  ...devRoutes,
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/', element: <Navigate to="/events" replace /> },
  /** Nhanh CONG KHAI — khong can dang nhap (MH-05, MH-06). */
  {
    element: <PublicLayout />,
    children: [
      { path: '/events', element: <PublicEventsPage /> },
      { path: '/events/:eventId', element: <PublicEventDetailPage /> },
    ],
  },
  { path: '/403', element: <ForbiddenPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        // Long trong RequireAuth: chi chan dieu huong, khong bao ve du lieu.
        element: <RequireFreshPassword />,
        children: [
      { path: '/verify-email', element: <VerifyEmailPage /> },
      /**
       * Duong cu tu buoc 3. KHONG xoa: co the da nam trong bookmark hay mot
       * duong dan cu dau do. Chuyen huong sang route cua dung vai tro de nguoi
       * dung van o trong khung layout cua minh, khong roi ra ngoai.
       */
      { path: '/change-password', element: <ChangePasswordRedirect /> },
      {
        element: <RequireRole allow={[ROLE.ADMIN]} />,
        children: [
          {
            path: '/admin',
            element: <AdminLayout />,
            children: [
              { path: 'change-password', element: <ChangePasswordPage /> },
              { index: true, element: <OverviewPage /> },
              { path: 'accounts', element: <UserAdminPage /> },
              { path: 'events', element: <EventAdminPage /> },
              { path: 'face-profiles', element: <FaceProfileAdminPage /> },
              { path: 'audit-log', element: <AuditLogPage /> },
            ],
          },
        ],
      },
      {
        element: <RequireRole allow={[ROLE.ORGANIZER]} />,
        children: [
          {
            path: '/organizer',
            element: <UserLayout />,
            children: [
              { path: 'change-password', element: <ChangePasswordPage /> },
              { index: true, element: <MyEventsPage /> },
              { path: 'events/new', element: <EventFormPage /> },
              { path: 'events/:eventId', element: <EventDetailPage /> },
              { path: 'events/:eventId/edit', element: <EventFormPage /> },
              { path: 'events/:eventId/checkin', element: <RecognitionPage /> },
              { path: 'events/:eventId/results', element: <ReviewSessionPage /> },
              { path: 'reports', element: <ReportPage /> },
            ],
          },
        ],
      },
      {
        element: <RequireRole allow={[ROLE.PARTICIPANT]} />,
        children: [
          {
            path: '/participant',
            element: <UserLayout />,
            children: [
              { path: 'change-password', element: <ChangePasswordPage /> },
              { index: true, element: <ParticipantHomePage /> },
              { path: 'history', element: <HistoryPage /> },
              { path: 'sessions/:sessionId', element: <SessionDetailPage /> },
            ],
          },
        ],
      },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);
