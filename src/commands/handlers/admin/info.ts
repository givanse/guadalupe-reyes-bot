import { jidDigits } from '../../../domain/jid.js';
import { aliasOf } from '../../../domain/member-label.js';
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
        return {
          alias: aliasOf(member.id, aliases) ?? '',
          name: member.displayName,
          number: jidDigits(member.id),
          timeZone: utcOffsetLabel(member.timeZone, context.now),
        };
      }),
    );
  },
};
