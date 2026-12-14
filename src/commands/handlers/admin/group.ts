import { jidDigits, jidLocalPart } from '../../../domain/jid.js';
import {
  groupConfig,
  NO_MEMBERS_YET,
  timeZoneLabel,
} from '../../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../../types/command-types.js';

export const groupCommand: CommandDefinition<CommandKind.Group> = {
  adminOnly: true,
  publicReply: false,
  handle(_command, context) {
    const { repositories } = context;
    const members = repositories.members.list();
    if (members.length === 0) {
      return NO_MEMBERS_YET;
    }
    const aliases = repositories.aliases.list();
    return groupConfig(
      members.map((member) => {
        const owned = aliases
          .filter((record) => {
            return record.phone === jidLocalPart(member.id);
          })
          .map((record) => {
            return record.alias;
          });
        return {
          alias: owned.length === 0 ? member.displayName : owned.join(', '),
          timeZone: timeZoneLabel(member.timeZone),
          number: jidDigits(member.id),
        };
      }),
    );
  },
};
