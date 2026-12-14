import { describe, expect, it } from 'vitest';
import type { GroupParticipant } from '@whiskeysockets/baileys';
import { resolveGroupParticipants } from '../../src/whatsapp/baileys-group-participants.js';

const ANA_PN = '5215511111111@s.whatsapp.net';
const BETO_PN = '5215522222222@s.whatsapp.net';
const BETO_LID = '100000000000002@lid';
const CECI_LID = '100000000000003@lid';
const BOT_PN = '5215599999999:7@s.whatsapp.net';
const BOT_LID = '100000000000009:7@lid';

function lookupFrom(
  table: Record<string, string>,
): (lid: string) => Promise<string | null> {
  return (lid) => {
    return Promise.resolve(table[lid] ?? null);
  };
}

describe('resolveGroupParticipants', () => {
  it('keeps phone participants and uses their notify name', async () => {
    const participants: GroupParticipant[] = [{ id: ANA_PN, notify: ' Ana ' }];

    expect(
      await resolveGroupParticipants(participants, [], lookupFrom({})),
    ).toEqual([{ id: ANA_PN, displayName: 'Ana', isGroupAdmin: false }]);
  });

  it('prefers the phone number carried by a LID participant', async () => {
    const participants: GroupParticipant[] = [
      { id: BETO_LID, lid: BETO_LID, phoneNumber: BETO_PN },
    ];

    expect(
      await resolveGroupParticipants(participants, [], lookupFrom({})),
    ).toEqual([{ id: BETO_PN, displayName: '', isGroupAdmin: false }]);
  });

  it('resolves a bare LID through the lookup and drops it when unknown', async () => {
    const participants: GroupParticipant[] = [
      { id: BETO_LID },
      { id: CECI_LID },
    ];

    expect(
      await resolveGroupParticipants(
        participants,
        [],
        lookupFrom({ [BETO_LID]: BETO_PN }),
      ),
    ).toEqual([{ id: BETO_PN, displayName: '', isGroupAdmin: false }]);
  });

  it('leaves out the bot itself and duplicates', async () => {
    const participants: GroupParticipant[] = [
      { id: BOT_LID, lid: BOT_LID },
      { id: ANA_PN },
      { id: ANA_PN },
      { id: '5215599999999@s.whatsapp.net' },
    ];

    expect(
      await resolveGroupParticipants(
        participants,
        [BOT_PN, BOT_LID],
        lookupFrom({}),
      ),
    ).toEqual([{ id: ANA_PN, displayName: '', isGroupAdmin: false }]);
  });

  it.each([
    ['admin', true],
    ['superadmin', true],
    [null, false],
    [undefined, false],
  ] as const)('reads the admin flag %s as %s', async (admin, expected) => {
    const participants: GroupParticipant[] = [{ id: ANA_PN, admin }];

    const [resolved] = await resolveGroupParticipants(
      participants,
      [],
      lookupFrom({}),
    );

    expect(resolved?.isGroupAdmin).toBe(expected);
  });
});
