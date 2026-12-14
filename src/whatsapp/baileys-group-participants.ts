import {
  isLidUser,
  isPnUser,
  jidNormalizedUser,
} from '@whiskeysockets/baileys';
import type { GroupParticipant as BaileysParticipant } from '@whiskeysockets/baileys';
import { asMemberId } from '../domain/identifiers.js';
import type { GroupParticipant } from '../types/whatsapp-types.js';

export type PhoneJidLookup = (lid: string) => Promise<string | null>;

function candidateJids(participant: BaileysParticipant): string[] {
  return [participant.phoneNumber, participant.id, participant.lid].filter(
    (jid): jid is string => {
      return jid !== undefined && jid !== '';
    },
  );
}

async function phoneJidOf(
  participant: BaileysParticipant,
  lookup: PhoneJidLookup,
): Promise<string | null> {
  const candidates = candidateJids(participant);
  const phoneJid = candidates.find((jid) => {
    return isPnUser(jid) === true;
  });
  if (phoneJid !== undefined) {
    return jidNormalizedUser(phoneJid);
  }
  for (const jid of candidates) {
    if (isLidUser(jid) === true) {
      const resolved = await lookup(jid);
      if (resolved !== null && isPnUser(resolved) === true) {
        return jidNormalizedUser(resolved);
      }
    }
  }
  return null;
}

export async function resolveGroupParticipants(
  participants: readonly BaileysParticipant[],
  selfJids: readonly string[],
  lookup: PhoneJidLookup,
): Promise<GroupParticipant[]> {
  const self = new Set(
    selfJids.map((jid) => {
      return jidNormalizedUser(jid);
    }),
  );
  const resolved: GroupParticipant[] = [];
  const seen = new Set<string>();
  for (const participant of participants) {
    const isSelf = candidateJids(participant).some((jid) => {
      return self.has(jidNormalizedUser(jid));
    });
    if (isSelf) {
      continue;
    }
    const phoneJid = await phoneJidOf(participant, lookup);
    if (phoneJid === null || seen.has(phoneJid)) {
      continue;
    }
    seen.add(phoneJid);
    resolved.push({
      id: asMemberId(phoneJid),
      displayName: (participant.notify ?? participant.name ?? '').trim(),
      isGroupAdmin:
        participant.admin === 'admin' || participant.admin === 'superadmin',
    });
  }
  return resolved;
}
