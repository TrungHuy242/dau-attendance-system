import { createBrowserRouter, Navigate } from 'react-router-dom';
import { RequireAuth, RequireFreshPassword, RequireRole } from './guards';
import { ROLE } from '@/shared/constants/roles';
import { AdminLayout } from '@/layouts/AdminLayout';
import { LecturerLayout } from '@/layouts/LecturerLayout';
import { StudentLayout } from '@/layouts/StudentLayout';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { ChangePasswordPage } from '@/features/auth/pages/ChangePasswordPage';
import { ChangePasswordRedirect } from '@/features/auth/pages/ChangePasswordRedirect';
import { ClassSectionAdminPage } from '@/features/admin/pages/ClassSectionAdminPage';
import { LecturerAssignmentPage } from '@/features/admin/pages/LecturerAssignmentPage';
import { UserAdminPage } from '@/features/admin/pages/UserAdminPage';
import { FaceProfileAdminPage } from '@/features/admin/pages/FaceProfileAdminPage';
import { StudentImportPage } from '@/features/admin/pages/StudentImportPage';
import { AuditLogPage } from '@/features/admin/pages/AuditLogPage';
import { OverviewPage } from '@/features/admin/pages/OverviewPage';
import { ForbiddenPage } from '@/shared/components/ForbiddenPage';
import { NotFoundPage } from '@/shared/components/NotFoundPage';
import { Placeholder } from '@/shared/components/Placeholder';
import { StyleguidePage } from '@/features/dev/pages/StyleguidePage';
import { ClassDetailPage } from '@/features/lecturer/pages/ClassDetailPage';
import { ClassSectionListPage } from '@/features/lecturer/pages/ClassSectionListPage';
import { EnrollmentPage } from '@/features/lecturer/pages/EnrollmentPage';
import { OpenSessionPage } from '@/features/lecturer/pages/OpenSessionPage';
import { RecognitionPage } from '@/features/lecturer/pages/RecognitionPage';
import { ReviewSessionPage } from '@/features/lecturer/pages/ReviewSessionPage';
import { CameraConfigPage } from '@/features/lecturer/pages/CameraConfigPage';
import { ReportPage } from '@/features/lecturer/pages/ReportPage';
import { StudentHomePage } from '@/features/student/pages/StudentHomePage';
import { HistoryPage } from '@/features/student/pages/HistoryPage';
import { SessionDetailPage } from '@/features/student/pages/SessionDetailPage';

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
              { path: 'import', element: <StudentImportPage /> },
              { path: 'assignment', element: <LecturerAssignmentPage /> },
              { path: 'face-profiles', element: <FaceProfileAdminPage /> },
              { path: 'audit-log', element: <AuditLogPage /> },
            ],
          },
        ],
      },
      {
        element: <RequireRole allow={[ROLE.LECTURER]} />,
        children: [
          {
            path: '/lecturer',
            element: <LecturerLayout />,
            children: [
              { path: 'change-password', element: <ChangePasswordPage /> },
              { index: true, element: <ClassSectionListPage /> },
              { path: 'classes/:classId', element: <ClassDetailPage /> },
              { path: 'session', element: <OpenSessionPage /> },
              { path: 'session/:sessionId/recognition', element: <RecognitionPage /> },
              { path: 'session/:sessionId/review', element: <ReviewSessionPage /> },
              { path: 'presence', element: <Placeholder title="Timeline ra/vào (S-27)" /> },
              { path: 'enrollment', element: <EnrollmentPage /> },
              { path: 'camera-config', element: <CameraConfigPage /> },
              { path: 'reports', element: <ReportPage /> },
            ],
          },
        ],
      },
      {
        element: <RequireRole allow={[ROLE.STUDENT]} />,
        children: [
          {
            path: '/student',
            element: <StudentLayout />,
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
