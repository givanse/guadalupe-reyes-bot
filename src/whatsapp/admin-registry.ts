import type { MemberId } from '../types/identifiers.js';

export interface AdminRegistry {
  isAdmin(id: MemberId): boolean;
  setGroupAdmins(ids: Iterable<MemberId>): void;
}

export function createAdminRegistry(
  configured: ReadonlySet<MemberId>,
): AdminRegistry {
  let groupAdmins: ReadonlySet<MemberId> = new Set();
  return {
    isAdmin(id) {
      return configured.has(id) || groupAdmins.has(id);
    },
    setGroupAdmins(ids) {
      groupAdmins = new Set(ids);
    },
  };
}
