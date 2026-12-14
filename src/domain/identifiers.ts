import type {
  DirectChatId,
  GroupId,
  LocalDate,
  MemberId,
  MessageId,
  TimeZoneId,
} from '../types/identifiers.js';

const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function asMemberId(value: string): MemberId {
  return value as MemberId;
}

export function asGroupId(value: string): GroupId {
  return value as GroupId;
}

export function asDirectChatId(value: string): DirectChatId {
  return value as DirectChatId;
}

export function asMessageId(value: string): MessageId {
  return value as MessageId;
}

export function parseLocalDate(value: string): LocalDate | null {
  const match = LOCAL_DATE_PATTERN.exec(value);
  if (match === null) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return value as LocalDate;
}

const UTC_OFFSET = /^(?:(?:UTC|GMT)\s*)?([+-])(\d{1,2})(?::?(\d{2}))?$/i;
const MAX_OFFSET_HOURS = 14;

export function parseUtcOffset(value: string): TimeZoneId | null {
  const match = UTC_OFFSET.exec(value.trim());
  if (match === null) {
    return null;
  }
  const hours = Number(match[2]);
  const minutes = Number(match[3] ?? '0');
  if (hours > MAX_OFFSET_HOURS || minutes > 59) {
    return null;
  }
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  return parseTimeZoneId(`${match[1]}${hh}:${mm}`);
}

export function parseTimeZoneId(value: string): TimeZoneId | null {
  if (value.trim() === '' || value !== value.trim()) {
    return null;
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
  } catch {
    return null;
  }
  return value as TimeZoneId;
}
