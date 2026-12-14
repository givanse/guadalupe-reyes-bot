import { toLocalDate } from '../../domain/day-boundary.js';
import { attendanceDays } from '../../domain/attendance.js';
import { attendance, noAttendanceYet } from '../../messages/es.js';
import { CommandKind } from '../../types/command-types.js';
import type { CommandDefinition } from '../../types/command-types.js';
import { resolveMemberTarget } from './admin/member-target.js';

export const attendanceCommand: CommandDefinition<CommandKind.Attendance> = {
  adminOnly: false,
  publicReply: true,
  handle(command, context) {
    const member = resolveMemberTarget(
      CommandKind.Attendance,
      command.member,
      context,
    );
    if (typeof member === 'string') {
      return member;
    }
    const { repositories } = context;
    const days = attendanceDays({
      submitted:
        repositories.submissions.listDatesByMember().get(member.id) ?? [],
      excused:
        repositories.excusedDays.listDatesByMember().get(member.id) ?? [],
      today: toLocalDate(context.now, member.timeZone),
    });
    if (days.length === 0) {
      return noAttendanceYet(member.displayName);
    }
    return attendance(member.displayName, days);
  },
};
