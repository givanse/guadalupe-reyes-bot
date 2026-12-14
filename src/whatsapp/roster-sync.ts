import type { Config } from '../config.js';
import type { Repositories } from '../db/create-repositories.js';
import { jidDigits } from '../domain/jid.js';
import type { Logger } from '../logger.js';
import type { AdminRegistry } from './admin-registry.js';
import type { WhatsAppTransport } from '../types/whatsapp-types.js';

export interface RosterSyncDeps {
  config: Pick<Config, 'groupId' | 'defaultTimeZone'>;
  repositories: Repositories;
  admins: Pick<AdminRegistry, 'setGroupAdmins'>;
  transport: Pick<WhatsAppTransport, 'listGroupParticipants'>;
  logger: Logger;
}

export function createRosterSync(deps: RosterSyncDeps): () => Promise<void> {
  const { config, repositories, admins, transport, logger } = deps;
  return async () => {
    try {
      const participants = await transport.listGroupParticipants(
        config.groupId,
      );
      admins.setGroupAdmins(
        participants
          .filter((participant) => {
            return participant.isGroupAdmin;
          })
          .map((participant) => {
            return participant.id;
          }),
      );
      let added = 0;
      for (const participant of participants) {
        if (repositories.members.findById(participant.id) !== undefined) {
          continue;
        }
        repositories.members.registerOrTouch({
          id: participant.id,
          displayName:
            participant.displayName === ''
              ? jidDigits(participant.id)
              : participant.displayName,
          defaultTimeZone: config.defaultTimeZone,
        });
        added += 1;
      }
      logger.info(
        { participants: participants.length, added },
        'synced group members',
      );
    } catch (error) {
      logger.warn({ err: error }, 'failed to sync group members');
    }
  };
}
