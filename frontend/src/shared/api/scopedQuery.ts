import {
  useMutation,
  useQuery,
  type UseMutationOptions,
  type UseMutationResult,
  type UseQueryOptions,
  type UseQueryResult,
} from '@tanstack/react-query';
import { queryClient } from './queryClient';
import type { ScopedKey } from './queryKeys';

/**
 * CUA DUY NHAT DI VAO TANSTACK QUERY.
 *
 * File nay la noi duy nhat trong `src/` duoc phep import `useQuery`,
 * `useMutation`, `useQueryClient` tu `@tanstack/react-query`. Moi noi khac bi
 * `no-restricted-imports` chan (xem `.oxlintrc.json`).
 *
 * Ly do: khoa cache phai mang `user.id` o dau, neu khong thi nguoi dang nhap sau
 * doc trung du lieu nguoi truoc — loi SEC-01 trong TODO.md. Nhac nhau nho la
 * khong du; o day rang buoc do duoc cuong che bang KIEU: `queryKey` phai la
 * `ScopedKey`, ma chi `scopedKey()` sinh ra duoc kieu do. Quen gan pham vi
 * la `tsc` bao loi ngay, khong cho toi luc chay.
 */

export function useScopedQuery<TQueryFnData, TError = Error, TData = TQueryFnData>(
  options: Omit<UseQueryOptions<TQueryFnData, TError, TData>, 'queryKey'> & {
    queryKey: ScopedKey;
  },
): UseQueryResult<TData, TError> {
  return useQuery(options);
}

export function useScopedMutation<
  TData = unknown,
  TError = Error,
  TVariables = void,
  TContext = unknown,
>(
  options: Omit<UseMutationOptions<TData, TError, TVariables, TContext>, 'mutationKey'> & {
    mutationKey?: ScopedKey;
  },
): UseMutationResult<TData, TError, TVariables, TContext> {
  return useMutation(options);
}

/**
 * Lam moi mot hay nhieu nhanh cache. Nhan `ScopedKey` nen khong the lo tay
 * `invalidateQueries()` trong — thao tac se xoa sach cache cua moi nguoi dung
 * dang nam trong bo nho, khong chi cua minh.
 */
export function invalidateScoped(...keys: readonly ScopedKey[]): Promise<void> {
  return Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey }))).then(
    () => undefined,
  );
}

/**
 * Lam moi DUNG mot khoa, khong lan xuong cac khoa con. Dung khi vua XOA mot muc: khoa danh sach
 * la tien to cua khoa chi tiet, `invalidateScoped` se refetch luon trang chi tiet dang mo -> 404
 * -> trang bi go truoc khi kip dieu huong di.
 */
export function invalidateScopedExact(key: ScopedKey): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: key, exact: true });
}

/** Doc du lieu dang nam trong cache, khong kich hoat request. */
export function getScopedData<T>(key: ScopedKey): T | undefined {
  return queryClient.getQueryData<T>(key);
}

/**
 * Ghi thang vao cache, KHONG goi mang. Dung cho vong nhan dien MH-23: ban ghi vua
 * tao den trong phan hoi `recognize` nen chen thang vao bang, thay
 * vi refetch ca bang toi 3 lan/giay.
 */
export function setScopedData<T>(key: ScopedKey, updater: (old: T | undefined) => T | undefined): void {
  queryClient.setQueryData<T>(key, updater);
}
