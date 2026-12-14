import { jidDigits } from '../../../domain/jid.js';
import { invalidCommand, memberNotFound } from '../../../messages/es.js';
import {
  CommandParseError,
  MemberTargetKind,
} from '../../../types/command-types.js';
import type {
  CommandContext,
  CommandKind,
  MemberTarget,
} from '../../../types/command-types.js';
import type { Member } from '../../../types/member-types.js';

export function resolveMemberTarget(
  kind: CommandKind,
  target: MemberTarget,
  context: CommandContext,
): Member | string {
  const { members } = context.repositories;
  switch (target.kind) {
    case MemberTargetKind.Reference: {
      return (
        members.findByReference(target.reference) ??
        memberNotFound(target.reference)
      );
    }
    case MemberTargetKind.Mention: {
      const mentionedId = context.message.mentionedIds[0];
      if (mentionedId === undefined) {
        return invalidCommand(CommandParseError.MissingMention, kind);
      }
      return (
        members.findById(mentionedId) ?? memberNotFound(jidDigits(mentionedId))
      );
    }
    default: {
      const unreachable: never = target;
      return unreachable;
    }
  }
}
