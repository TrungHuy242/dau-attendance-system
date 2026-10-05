/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-13 — Ho so khuon mat + hang cho duyet trung (UC-21, UC-22). Hai the; the dang mo nam
 * tren duong dan (`?tab=review`) de tong quan dan thang toi hang cho. KHONG man nao co anh.
 * Goi GET /face-profiles, GET /admin/face-reviews.
 */
import { Tabs } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/shared/components/PageHeader';
import { FaceProfileList } from '../components/FaceProfileList';
import { FaceReviewQueue } from '../components/FaceReviewQueue';
import { FACE_PROFILE_ADMIN_LABEL as L, FACE_REVIEW_LABEL as LR } from '../constants/labels';
import { useFaceReviews } from '../hooks/useFaceReviews';

export function FaceProfileAdminPage() {
  const [params, setParams] = useSearchParams();
  const the = params.get('tab') === 'review' ? 'review' : 'profiles';
  const choDuyet = useFaceReviews();

  return (
    <>
      <PageHeader title={L.pageTitle} description={L.pageDescription} />
      <Tabs
        activeKey={the}
        onChange={(k) => setParams(k === 'review' ? { tab: 'review' } : {}, { replace: true })}
        items={[
          { key: 'profiles', label: LR.tabProfiles, children: <FaceProfileList /> },
          { key: 'review', label: LR.tabReviews(choDuyet.data?.length ?? 0), children: <FaceReviewQueue /> },
        ]}
      />
    </>
  );
}
