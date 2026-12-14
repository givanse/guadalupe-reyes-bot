import { jidDigits, jidLocalPart } from '../../../domain/jid.js';
import { utcOffsetLabel } from '../../../domain/utc-offset.js';
import { memberInfo, NO_MEMBERS_YET } from '../../../messages/es.js';
import type {
  CommandDefinition,
  CommandKind,
} from '../../../types/command-types.js';

export const infoCommand: CommandDefinition<CommandKind.Info> = {
  adminOnly: true,
  publicReply: false,
  handle(_command, context) {
    const { repositories } = context;
    const members = repositories.members.list();
    if (members.length === 0) {
      return NO_MEMBERS_YET;
    }
    const aliases = repositories.aliases.list();
    return memberInfo(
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
          timeZone: utcOffsetLabel(member.timeZone, context.now),
          number: jidDigits(member.id),
        };
      }),
    );
  },
};
