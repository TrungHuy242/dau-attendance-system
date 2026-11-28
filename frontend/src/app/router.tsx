import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom';
import { RequireAuth, RequireFreshPassword, RequireBanToChuc, RequireRole } from './guards';
import { ROLE } from '@/shared/constants/roles';
import { AdminLayout } from '@/layouts/AdminLayout';
import { PublicLayout } from '@/layouts/PublicLayout';
import { UserLayout } from '@/layouts/UserLayout';
import { lazyNamed } from './lazyNamed';



// Chuyển toàn bộ các trang sang React.lazy để tách bundle theo route (Đợt A - A2)
const LoginPage = lazyNamed(() => import('@/features/auth/pages/LoginPage'), 'LoginPage');
const ChangePasswordPage = lazyNamed(() => import('@/features/auth/pages/ChangePasswordPage'), 'ChangePasswordPage');
const ChangePasswordRedirect = lazyNamed(() => import('@/features/auth/pages/ChangePasswordRedirect'), 'ChangePasswordRedirect');
const PublicEventsPage = lazyNamed(() => import('@/features/public/pages/PublicEventsPage'), 'PublicEventsPage');
const PublicEventDetailPage = lazyNamed(() => import('@/features/public/pages/PublicEventDetailPage'), 'PublicEventDetailPage');
const RegisterByLinkPage = lazyNamed(() => import('@/features/public/pages/RegisterByLinkPage'), 'RegisterByLinkPage');
const OverviewPage = lazyNamed(() => import('@/features/admin/pages/OverviewPage'), 'OverviewPage');
const UserAdminPage = lazyNamed(() => import('@/features/admin/pages/UserAdminPage'), 'UserAdminPage');
const EventAdminPage = lazyNamed(() => import('@/features/admin/pages/EventAdminPage'), 'EventAdminPage');
const FaceProfileAdminPage = lazyNamed(() => import('@/features/admin/pages/FaceProfileAdminPage'), 'FaceProfileAdminPage');
const AuditLogPage = lazyNamed(() => import('@/features/admin/pages/AuditLogPage'), 'AuditLogPage');
const MyEventsPage = lazyNamed(() => import('@/features/organizer/pages/MyEventsPage'), 'MyEventsPage');
const EventFormPage = lazyNamed(() => import('@/features/organizer/pages/EventFormPage'), 'EventFormPage');
const EventDetailPage = lazyNamed(() => import('@/features/organizer/pages/EventDetailPage'), 'EventDetailPage');
const RecognitionPage = lazyNamed(() => import('@/features/organizer/pages/RecognitionPage'), 'RecognitionPage');
const ReviewSessionPage = lazyNamed(() => import('@/features/organizer/pages/ReviewSessionPage'), 'ReviewSessionPage');
const MovementLogPage = lazyNamed(() => import('@/features/organizer/pages/MovementLogPage'), 'MovementLogPage');
const ReportPage = lazyNamed(() => import('@/features/organizer/pages/ReportPage'), 'ReportPage');
const StationPage = lazyNamed(() => import('@/features/organizer/pages/StationPage'), 'StationPage');
const ParticipantHomePage = lazyNamed(() => import('@/features/participant/pages/ParticipantHomePage'), 'ParticipantHomePage');
const FaceProfilePage = lazyNamed(() => import('@/features/participant/pages/FaceProfilePage'), 'FaceProfilePage');
const HistoryPage = lazyNamed(() => import('@/features/participant/pages/HistoryPage'), 'HistoryPage');
const ForbiddenPage = lazyNamed(() => import('@/shared/components/ForbiddenPage'), 'ForbiddenPage');
const NotFoundPage = lazyNamed(() => import('@/shared/components/NotFoundPage'), 'NotFoundPage');

// StyleguidePage chỉ được import() bên trong nhánh import.meta.env.DEV, để bản build production hoàn toàn sạch
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? (() => {
      const StyleguidePage = lazyNamed(
        () => import('@/features/dev/pages/StyleguidePage'),
        'StyleguidePage',
      );
      return [{ path: '/dev/styleguide', element: <StyleguidePage /> }];
    })()
  : [];

export const router = createBrowserRouter([
  ...devRoutes,
  { path: '/login', element: <LoginPage /> },
  // Da go tu tao tai khoan (BR-44, docs/06). Giu duong cu chuyen ve dang nhap cho link / bookmark cu.
  { path: '/register', element: <Navigate to="/login" replace /> },
  { path: '/', element: <Navigate to="/events" replace /> },
  /** Nhánh CÔNG KHAI — không cần đăng nhập (MH-05, MH-06). */
  {
    element: <PublicLayout />,
    children: [
      { path: '/events', element: <PublicEventsPage /> },
      { path: '/events/:eventId', element: <PublicEventDetailPage /> },
      // MH-08 — link / ma QR dang ky do nguoi quan ly phat (docs/05).
      { path: '/dk/:eventId', element: <RegisterByLinkPage /> },
    ],
  },
  { path: '/403', element: <ForbiddenPage /> },
  // MH-23b — dien thoai lam tram camera, mo bang ma QR, KHONG dang nhap (docs/09 muc 3).
  { path: '/tram/:code', element: <StationPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        // Lồng trong RequireAuth: chỉ chặn điều hướng, không bảo vệ dữ liệu.
        element: <RequireFreshPassword />,
        children: [
          /**
           * Đường cũ từ bước 3. KHÔNG xóa: có thể đã nằm trong bookmark hay một
           * đường dẫn cũ đâu đó. Chuyển hướng sang route của đúng vai trò để người
           * dùng vẫn ở trong khung layout của mình, không rơi ra ngoài.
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
            // Nguoi quan ly + sinh vien trong ban to chuc (docs/09 muc 6). Tao su kien van chi nguoi quan ly.
            element: <RequireBanToChuc />,
            children: [
              {
                path: '/organizer',
                element: <UserLayout />,
                children: [
                  { path: 'change-password', element: <ChangePasswordPage /> },
                  { index: true, element: <MyEventsPage /> },
                  {
                    element: <RequireRole allow={[ROLE.ORGANIZER]} />,
                    children: [{ path: 'events/new', element: <EventFormPage /> }],
                  },
                  { path: 'events/:eventId', element: <EventDetailPage /> },
                  { path: 'events/:eventId/edit', element: <EventFormPage /> },
                  { path: 'events/:eventId/checkin', element: <RecognitionPage /> },
                  { path: 'events/:eventId/results', element: <ReviewSessionPage /> },
                  { path: 'events/:eventId/movements', element: <MovementLogPage /> },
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
                  { path: 'face-profile', element: <FaceProfilePage /> },
                  { path: 'history', element: <HistoryPage /> },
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
