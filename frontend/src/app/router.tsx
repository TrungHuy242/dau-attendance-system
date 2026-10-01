import { createBrowserRouter, Navigate } from 'react-router-dom';
import { RequireAuth, RequireFreshPassword, RequireRole } from './guards';
import { ROLE } from '@/shared/constants/roles';
import { AdminLayout } from '@/layouts/AdminLayout';
import { UserLayout } from '@/layouts/UserLayout';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { ChangePasswordPage } from '@/features/auth/pages/ChangePasswordPage';
import { ChangePasswordRedirect } from '@/features/auth/pages/ChangePasswordRedirect';
import { ClassSectionAdminPage } from '@/features/admin/pages/ClassSectionAdminPage';
import { UserAdminPage } from '@/features/admin/pages/UserAdminPage';
import { FaceProfileAdminPage } from '@/features/admin/pages/FaceProfileAdminPage';
import { AuditLogPage } from '@/features/admin/pages/AuditLogPage';
import { OverviewPage } from '@/features/admin/pages/OverviewPage';
import { ForbiddenPage } from '@/shared/components/ForbiddenPage';
import { NotFoundPage } from '@/shared/components/NotFoundPage';
import { StyleguidePage } from '@/features/dev/pages/StyleguidePage';
import { ClassDetailPage } from '@/features/organizer/pages/ClassDetailPage';
import { ClassSectionListPage } from '@/features/organizer/pages/ClassSectionListPage';
import { EnrollmentPage } from '@/features/organizer/pages/EnrollmentPage';
import { OpenSessionPage } from '@/features/organizer/pages/OpenSessionPage';
import { RecognitionPage } from '@/features/organizer/pages/RecognitionPage';
import { ReviewSessionPage } from '@/features/organizer/pages/ReviewSessionPage';
import { ReportPage } from '@/features/organizer/pages/ReportPage';
import { StudentHomePage } from '@/features/participant/pages/StudentHomePage';
import { HistoryPage } from '@/features/participant/pages/HistoryPage';
import { SessionDetailPage } from '@/features/participant/pages/SessionDetailPage';

// Chi ton tai o moi truong dev. Vite loai bo nhanh nay khoi ban build production.
const devRoutes = import.meta.env.DEV
  ? [{ path: '/dev/styleguide', element: <StyleguidePage /> }]
  : [];

export const router = createBrowserRouter([
  ...devRoutes,
  { path: '/login', element: <LoginPage /> },
  { path: '/403', element: <ForbiddenPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        // Long trong RequireAuth: chi chan dieu huong, khong bao ve du lieu.
        element: <RequireFreshPassword />,
        children: [
      { path: '/', element: <Navigate to="/login" replace /> },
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
              { path: 'classes', element: <ClassSectionAdminPage /> },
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
              { index: true, element: <ClassSectionListPage /> },
              { path: 'classes/:classId', element: <ClassDetailPage /> },
              { path: 'session', element: <OpenSessionPage /> },
              { path: 'session/:sessionId/recognition', element: <RecognitionPage /> },
              { path: 'session/:sessionId/review', element: <ReviewSessionPage /> },
              { path: 'enrollment', element: <EnrollmentPage /> },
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
              { index: true, element: <StudentHomePage /> },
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
