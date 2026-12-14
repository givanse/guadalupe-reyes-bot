import cron from 'node-cron';
import { z } from 'zod';
import type { LevelWithSilent } from 'pino';
import { asGroupId, asMemberId, parseTimeZoneId } from './domain/identifiers.js';
import { isPhoneDigits } from './domain/phone.js';
import type { GroupId, MemberId, TimeZoneId } from './types/identifiers.js';

export interface Config {
  groupId: GroupId;
  adminIds: ReadonlySet<MemberId>;
  defaultTimeZone: TimeZoneId;
  summaryCron: string;
  summaryTimeZone: TimeZoneId;
  dataDir: string;
  databasePath: string;
  authDir: string;
  logLevel: LevelWithSilent;
  alertWebhookUrl: string | null;
}

export class ConfigError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`Invalid configuration:\n${issues.map((issue) => {
      return `- ${issue}`;
    }).join('\n')}`);
    this.name = 'ConfigError';
    this.issues = issues;
  }
}

const LOG_LEVELS = [
  'fatal',
  'error',
  'warn',
  'info',
  'debug',
  'trace',
  'silent',
] as const satisfies readonly LevelWithSilent[];

const JID_PATTERN = /^[^@\s]+@[^@\s]+$/;

function optionalString(value: string | undefined): string | undefined {
  if (value === undefined || value.trim() === '') {
    return undefined;
  }
  return value.trim();
}

const timeZoneSchema = z.string().transform((value, ctx) => {
  const timeZone = parseTimeZoneId(value);
  if (timeZone === null) {
    ctx.addIssue({
      code: 'custom',
      message: `"${value}" is not a valid IANA time zone`,
    });
    return z.NEVER;
  }
  return timeZone;
});

const adminIdsSchema = z.string().transform((value, ctx) => {
  const ids = new Set<MemberId>();
  for (const rawEntry of value.split(',')) {
    const entry = rawEntry.trim();
    if (entry === '') {
      continue;
    }
    if (JID_PATTERN.test(entry)) {
      ids.add(asMemberId(entry));
    } else if (isPhoneDigits(entry.replace(/^\+/, ''))) {
      ids.add(asMemberId(`${entry.replace(/^\+/, '')}@s.whatsapp.net`));
    } else {
      ctx.addIssue({
        code: 'custom',
        message: `"${entry}" is neither a JID nor a phone number`,
      });
    }
  }
  return ids;
});

const envSchema = z.object({
  GROUP_ID: z
    .string({ error: 'GROUP_ID is required' })
    .refine(
      (value) => {
        return JID_PATTERN.test(value) && value.endsWith('@g.us');
      },
      { error: 'GROUP_ID must be a group JID ending with @g.us' },
    )
    .transform((value) => {
      return asGroupId(value);
    }),
  ADMIN_IDS: adminIdsSchema.prefault(''),
  DEFAULT_TIME_ZONE: timeZoneSchema.prefault('America/Mexico_City'),
  SUMMARY_CRON: z
    .string()
    .refine(
      (value) => {
        return cron.validate(value);
      },
      { error: 'SUMMARY_CRON is not a valid cron expression' },
    )
    .default('0 21 * * *'),
  SUMMARY_TIME_ZONE: timeZoneSchema.optional(),
  DATA_DIR: z.string().default('./data'),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  ALERT_WEBHOOK_URL: z
    .url({
      protocol: /^https?$/,
      error: 'ALERT_WEBHOOK_URL must be an http or https URL',
    })
    .optional(),
});

export function loadConfig(env: Record<string, string | undefined>): Config {
  const result = envSchema.safeParse({
    GROUP_ID: optionalString(env.GROUP_ID),
    ADMIN_IDS: optionalString(env.ADMIN_IDS),
    DEFAULT_TIME_ZONE: optionalString(env.DEFAULT_TIME_ZONE),
    SUMMARY_CRON: optionalString(env.SUMMARY_CRON),
    SUMMARY_TIME_ZONE: optionalString(env.SUMMARY_TIME_ZONE),
    DATA_DIR: optionalString(env.DATA_DIR),
    LOG_LEVEL: optionalString(env.LOG_LEVEL),
    ALERT_WEBHOOK_URL: optionalString(env.ALERT_WEBHOOK_URL),
  });
  if (!result.success) {
    throw new ConfigError(
      result.error.issues.map((issue) => {
        const key = issue.path.join('.');
        return key === '' ? issue.message : `${key}: ${issue.message}`;
      }),
    );
  }
  const parsed = result.data;
  const dataDir = parsed.DATA_DIR.replace(/\/+$/, '');
  return {
    groupId: parsed.GROUP_ID,
    adminIds: parsed.ADMIN_IDS,
    defaultTimeZone: parsed.DEFAULT_TIME_ZONE,
    summaryCron: parsed.SUMMARY_CRON,
    summaryTimeZone: parsed.SUMMARY_TIME_ZONE ?? parsed.DEFAULT_TIME_ZONE,
    dataDir,
    databasePath: `${dataDir}/bot.sqlite`,
    authDir: `${dataDir}/auth`,
    logLevel: parsed.LOG_LEVEL,
    alertWebhookUrl: parsed.ALERT_WEBHOOK_URL ?? null,
  };
}
