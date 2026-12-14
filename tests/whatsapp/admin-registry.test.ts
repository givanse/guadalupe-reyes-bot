import { describe, expect, it } from 'vitest';
import { asMemberId } from '../../src/domain/identifiers.js';
import { createAdminRegistry } from '../../src/whatsapp/admin-registry.js';

const CONFIGURED = asMemberId('5215511111111@s.whatsapp.net');
const IN_GROUP = asMemberId('5215522222222@s.whatsapp.net');
const NOBODY = asMemberId('5215533333333@s.whatsapp.net');

describe('createAdminRegistry', () => {
  it('knows only the configured admins until the group is read', () => {
    const admins = createAdminRegistry(new Set([CONFIGURED]));

    expect(admins.isAdmin(CONFIGURED)).toBe(true);
    expect(admins.isAdmin(IN_GROUP)).toBe(false);
  });

  it('adds the group admins and drops the ones who are no longer listed', () => {
    const admins = createAdminRegistry(new Set([CONFIGURED]));

    admins.setGroupAdmins([IN_GROUP]);

    expect(admins.isAdmin(IN_GROUP)).toBe(true);
    expect(admins.isAdmin(NOBODY)).toBe(false);

    admins.setGroupAdmins([]);

    expect(admins.isAdmin(IN_GROUP)).toBe(false);
    expect(admins.isAdmin(CONFIGURED)).toBe(true);
  });
});
