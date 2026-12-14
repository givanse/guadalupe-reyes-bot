import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../src/config.js';

const GROUP_ID = '120363000000000000@g.us';

describe('loadConfig', () => {
  it('reads a fully specified environment', () => {
    const config = loadConfig({
      GROUP_ID,
      ADMIN_IDS: '5215512345678@s.whatsapp.net',
      DEFAULT_TIME_ZONE: 'America/Mexico_City',
      SUMMARY_CRON: '30 22 * * *',
      SUMMARY_TIME_ZONE: 'Europe/Madrid',
      DATA_DIR: '/var/lib/bot',
      LOG_LEVEL: 'debug',
      ALERT_WEBHOOK_URL: 'https://ntfy.sh/family-bot',
    });

    expect(config).toEqual({
      groupId: GROUP_ID,
      adminIds: new Set(['5215512345678@s.whatsapp.net']),
      defaultTimeZone: 'America/Mexico_City',
      summaryCron: '30 22 * * *',
      summaryTimeZone: 'Europe/Madrid',
      dataDir: '/var/lib/bot',
      databasePath: '/var/lib/bot/bot.sqlite',
      authDir: '/var/lib/bot/auth',
      logLevel: 'debug',
      alertWebhookUrl: 'https://ntfy.sh/family-bot',
    });
  });

  it('applies defaults when only GROUP_ID is set', () => {
    const config = loadConfig({ GROUP_ID });

    expect(config).toEqual({
      groupId: GROUP_ID,
      adminIds: new Set(),
      defaultTimeZone: 'America/Mexico_City',
      summaryCron: '0 21 * * *',
      summaryTimeZone: 'America/Mexico_City',
      dataDir: './data',
      databasePath: './data/bot.sqlite',
      authDir: './data/auth',
      logLevel: 'info',
      alertWebhookUrl: null,
    });
  });

  it('uses DEFAULT_TIME_ZONE for the summary when SUMMARY_TIME_ZONE is unset', () => {
    const config = loadConfig({
      GROUP_ID,
      DEFAULT_TIME_ZONE: 'America/Mexico_City',
    });

    expect(config.summaryTimeZone).toBe('America/Mexico_City');
  });

  it('treats empty values as unset', () => {
    const config = loadConfig({ GROUP_ID, DEFAULT_TIME_ZONE: '', ADMIN_IDS: '' });

    expect(config.defaultTimeZone).toBe('America/Mexico_City');
    expect(config.adminIds.size).toBe(0);
  });

  it('parses admin JIDs and bare phone numbers into JIDs', () => {
    const config = loadConfig({
      GROUP_ID,
      ADMIN_IDS: ' 5215512345678 , +34600111222,123456789@lid,, ',
    });

    expect([...config.adminIds].sort()).toEqual([
      '123456789@lid',
      '34600111222@s.whatsapp.net',
      '5215512345678@s.whatsapp.net',
    ]);
  });

  it.each([
    ['missing GROUP_ID', {}],
    ['GROUP_ID that is not a group JID', { GROUP_ID: '5215512345678@s.whatsapp.net' }],
    ['unknown DEFAULT_TIME_ZONE', { GROUP_ID, DEFAULT_TIME_ZONE: 'Mars/Base' }],
    ['unknown SUMMARY_TIME_ZONE', { GROUP_ID, SUMMARY_TIME_ZONE: 'Nope/Nope' }],
    ['invalid SUMMARY_CRON', { GROUP_ID, SUMMARY_CRON: 'every evening' }],
    ['malformed ADMIN_IDS entry', { GROUP_ID, ADMIN_IDS: 'tio pepe' }],
    ['unknown LOG_LEVEL', { GROUP_ID, LOG_LEVEL: 'loud' }],
    ['ALERT_WEBHOOK_URL that is not a URL', { GROUP_ID, ALERT_WEBHOOK_URL: 'ntfy' }],
    [
      'ALERT_WEBHOOK_URL with another protocol',
      { GROUP_ID, ALERT_WEBHOOK_URL: 'ftp://example.com/topic' },
    ],
  ])('throws ConfigError for %s', (_label, env) => {
    expect(() => {
      return loadConfig(env);
    }).toThrow(ConfigError);
  });

  it('names every offending variable in the error', () => {
    let caught: unknown;
    try {
      loadConfig({ DEFAULT_TIME_ZONE: 'Mars/Base', SUMMARY_CRON: 'nope' });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ConfigError);
    const issues = (caught as ConfigError).issues.join('\n');
    expect(issues).toContain('GROUP_ID');
    expect(issues).toContain('DEFAULT_TIME_ZONE');
    expect(issues).toContain('SUMMARY_CRON');
  });
});
