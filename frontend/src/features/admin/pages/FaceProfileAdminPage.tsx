/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-13 — Ho so khuon mat + danh sach "Cho xac minh" (UC-21, UC-22). Hai the; the dang mo nam
 * tren duong dan (`?tab=review`) de tong quan dan thang toi danh sach. KHONG man nao co anh.
 * Goi GET /face-profiles, GET /admin/face-verifications. Admin chi xem + vo hieu hoa (BR-27).
 */
import { Tabs } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/shared/components/PageHeader';
import { FaceProfileList } from '../components/FaceProfileList';
import { FaceVerificationList } from '../components/FaceVerificationList';
import { FACE_PROFILE_ADMIN_LABEL as L, FACE_VERIFY_LABEL as LR } from '../constants/labels';
import { useFaceVerifications } from '../hooks/useFaceVerifications';

export function FaceProfileAdminPage() {
  const [params, setParams] = useSearchParams();
  const the = params.get('tab') === 'review' ? 'review' : 'profiles';
  const choXacMinh = useFaceVerifications();

  return (
    <>
      <PageHeader title={L.pageTitle} description={L.pageDescription} />
      <Tabs
        activeKey={the}
        onChange={(k) => setParams(k === 'review' ? { tab: 'review' } : {}, { replace: true })}
        items={[
          { key: 'profiles', label: LR.tabProfiles, children: <FaceProfileList /> },
          { key: 'review', label: LR.tabPending(choXacMinh.data?.length ?? 0), children: <FaceVerificationList /> },
        ]}
      />
    </>
  );
}
