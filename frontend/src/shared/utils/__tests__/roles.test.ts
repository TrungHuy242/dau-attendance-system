import { describe, expect, it } from 'vitest';
import { ROLE, ROLE_SET } from '@/shared/constants/roles';
import { hasAnyRole, hasRole, homePathOf, isValidRoleSet, primaryRole } from '../roles';

/**
 * Phu: vai tro cong don (docs/04 muc 1) — tap hop le, vai tro dai dien, kiem "co chua".
 * KHONG phu: guard o router va o may chu — handlers.test.ts phu phia may chu.
 */
describe('Vai tro cong don — tap hop le (docs/04 muc 1)', () => {
  it.each([
    [[ROLE.ADMIN], true],
    [[ROLE.PARTICIPANT], true],
    [[ROLE.PARTICIPANT, ROLE.ORGANIZER], true],
    [[ROLE.ORGANIZER, ROLE.PARTICIPANT], true],
    [[ROLE.ORGANIZER], false],
    [[ROLE.ADMIN, ROLE.PARTICIPANT], false],
    [[ROLE.ADMIN, ROLE.ORGANIZER], false],
    [[ROLE.PARTICIPANT, ROLE.PARTICIPANT], false],
    [[], false],
  ] as const)('%j -> %s', (roles, hopLe) => {
    expect(isValidRoleSet(roles)).toBe(hopLe);
  });

  it('moi tap ROLE_SET ma Admin chon deu hop le', () => {
    for (const tap of Object.values(ROLE_SET)) expect(isValidRoleSet(tap)).toBe(true);
  });
});

describe('Vai tro dai dien va trang chu', () => {
  it('nguoi quan ly vao trang quan ly, du cung la nguoi tham gia', () => {
    const u = { roles: [ROLE.PARTICIPANT, ROLE.ORGANIZER] };
    expect(primaryRole(u.roles)).toBe(ROLE.ORGANIZER);
    expect(homePathOf(u)).toBe('/organizer');
  });

  it('nguoi tham gia thuan vao /participant, admin vao /admin', () => {
    expect(homePathOf({ roles: [ROLE.PARTICIPANT] })).toBe('/participant');
    expect(homePathOf({ roles: [ROLE.ADMIN] })).toBe('/admin');
  });

  it('kiem "co chua" chu khong kiem "bang"', () => {
    const u = { roles: [ROLE.PARTICIPANT, ROLE.ORGANIZER] };
    expect(hasRole(u, ROLE.PARTICIPANT)).toBe(true);
    expect(hasRole(u, ROLE.ADMIN)).toBe(false);
    expect(hasAnyRole(u, [ROLE.ADMIN, ROLE.ORGANIZER])).toBe(true);
    expect(hasRole(null, ROLE.PARTICIPANT)).toBe(false);
  });
});
