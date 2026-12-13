import type { MemberId, TimeZoneId } from './identifiers.js';

export interface Member {
  id: MemberId;
  displayName: string;
  timeZone: TimeZoneId;
}
