import readline from 'node:readline';
import { createApp } from '../app.js';
import type { Config } from '../config.js';
import { openDatabase } from '../db/client.js';
import { createRepositories } from '../db/create-repositories.js';
import { toLocalDate } from '../domain/day-boundary.js';
import {
  asGroupId,
  asMemberId,
  parseTimeZoneId,
} from '../domain/identifiers.js';
import { createLogger } from '../logger.js';
import type { MemberId, TimeZoneId } from '../types/identifiers.js';
import { BaileysLocalTransport } from '../whatsapp/baileys-local-transport.js';
import { SimClock } from './sim-clock.js';

const PHONE_BASE = 5215500000000;
const GROUP_ID = asGroupId('sim-group@g.us');

enum SimCommandKind {
  As = 'as',
  Media = 'media',
  Day = 'day',
  Time = 'time',
  Summary = 'summary',
  Members = 'members',
  Help = 'help',
  Quit = 'quit',
}

enum SimParseKind {
  Blank = 'blank',
  Error = 'error',
  Command = 'command',
}

type SoloKind =
  | SimCommandKind.Summary
  | SimCommandKind.Members
  | SimCommandKind.Help
  | SimCommandKind.Quit;

type SimCommand =
  | { kind: SimCommandKind.As; name: string; text: string }
  | {
      kind: SimCommandKind.Media;
      name: string;
      caption: string | undefined;
    }
  | { kind: SimCommandKind.Day; days: number }
  | { kind: SimCommandKind.Time; instant: Date }
  | { kind: SoloKind };

type SimParse =
  | { kind: SimParseKind.Blank }
  | { kind: SimParseKind.Error; message: string }
  | { kind: SimParseKind.Command; command: SimCommand };

function createMemberIds(): (name: string) => MemberId {
  const ids = new Map<string, MemberId>();
  let next = 1;
  return (name: string): MemberId => {
    const key = name.trim().toLowerCase();
    if (key === '') {
      throw new Error('member name is empty');
    }
    const existing = ids.get(key);
    if (existing !== undefined) {
      return existing;
    }
    const id = asMemberId(`${PHONE_BASE + next}@s.whatsapp.net`);
    next += 1;
    ids.set(key, id);
    return id;
  };
}

function defaultTimeZone(): TimeZoneId {
  const raw = process.env.DEFAULT_TIME_ZONE;
  const value = raw === undefined || raw.trim() === '' ? 'UTC' : raw.trim();
  const timeZone = parseTimeZoneId(value);
  if (timeZone === null) {
    console.error(`DEFAULT_TIME_ZONE "${value}" is not a valid IANA time zone`);
    process.exit(1);
  }
  return timeZone;
}

function error(message: string): SimParse {
  return { kind: SimParseKind.Error, message };
}

const SIM_COMMANDS: Record<string, SimCommandKind> = {
  [SimCommandKind.As]: SimCommandKind.As,
  [SimCommandKind.Media]: SimCommandKind.Media,
  [SimCommandKind.Day]: SimCommandKind.Day,
  [SimCommandKind.Time]: SimCommandKind.Time,
  [SimCommandKind.Summary]: SimCommandKind.Summary,
  [SimCommandKind.Members]: SimCommandKind.Members,
  [SimCommandKind.Help]: SimCommandKind.Help,
  [SimCommandKind.Quit]: SimCommandKind.Quit,
};

function lookupKind(name: string): SimCommandKind | null {
  return SIM_COMMANDS[name] ?? null;
}

function splitName(rest: string): { name: string; text: string } | null {
  const trimmed = rest.trim();
  if (trimmed === '') {
    return null;
  }
  const splitAt = trimmed.search(/\s/);
  if (splitAt === -1) {
    return { name: trimmed, text: '' };
  }
  return {
    name: trimmed.slice(0, splitAt),
    text: trimmed.slice(splitAt).trim(),
  };
}

function parseAs(rest: string): SimParse {
  const named = splitName(rest);
  if (named === null || named.text === '') {
    return error('usage: /as <name> <text>');
  }
  return {
    kind: SimParseKind.Command,
    command: {
      kind: SimCommandKind.As,
      name: named.name,
      text: named.text,
    },
  };
}

function parseMedia(rest: string): SimParse {
  const named = splitName(rest);
  if (named === null) {
    return error('usage: /media <name> [caption]');
  }
  return {
    kind: SimParseKind.Command,
    command: {
      kind: SimCommandKind.Media,
      name: named.name,
      caption: named.text === '' ? undefined : named.text,
    },
  };
}

function parseDay(rest: string): SimParse {
  const match = /^([+-])(\d+)$/.exec(rest.trim());
  if (match === null) {
    return error('usage: /day <+n|-n>');
  }
  const sign = match[1];
  const digits = match[2];
  if (sign === undefined || digits === undefined) {
    return error('usage: /day <+n|-n>');
  }
  const magnitude = Number(digits);
  if (!Number.isSafeInteger(magnitude)) {
    return error('usage: /day <+n|-n>');
  }
  const days = sign === '-' ? -magnitude : magnitude;
  return {
    kind: SimParseKind.Command,
    command: { kind: SimCommandKind.Day, days },
  };
}

function parseTime(rest: string): SimParse {
  const instant = new Date(rest.trim());
  if (
    Number.isNaN(instant.getTime()) ||
    Math.floor(instant.getTime() / 1000) <= 0
  ) {
    return error('usage: /time <ISO-8601 instant after 1970>');
  }
  return {
    kind: SimParseKind.Command,
    command: { kind: SimCommandKind.Time, instant },
  };
}

function parseSolo(kind: SoloKind, rest: string): SimParse {
  if (rest.trim() !== '') {
    return error(`usage: /${kind}`);
  }
  switch (kind) {
    case SimCommandKind.Summary: {
      return {
        kind: SimParseKind.Command,
        command: { kind },
      };
    }
    case SimCommandKind.Members: {
      return {
        kind: SimParseKind.Command,
        command: { kind },
      };
    }
    case SimCommandKind.Help: {
      return {
        kind: SimParseKind.Command,
        command: { kind },
      };
    }
    case SimCommandKind.Quit: {
      return {
        kind: SimParseKind.Command,
        command: { kind },
      };
    }
    default: {
      const unreachable: never = kind;
      return unreachable;
    }
  }
}

function parseCommand(kind: SimCommandKind, rest: string): SimParse {
  switch (kind) {
    case SimCommandKind.As: {
      return parseAs(rest);
    }
    case SimCommandKind.Media: {
      return parseMedia(rest);
    }
    case SimCommandKind.Day: {
      return parseDay(rest);
    }
    case SimCommandKind.Time: {
      return parseTime(rest);
    }
    case SimCommandKind.Summary:
    case SimCommandKind.Members:
    case SimCommandKind.Help:
    case SimCommandKind.Quit: {
      return parseSolo(kind, rest);
    }
    default: {
      const unreachable: never = kind;
      return unreachable;
    }
  }
}

function parseLine(line: string): SimParse {
  const trimmed = line.trim();
  if (trimmed === '') {
    return { kind: SimParseKind.Blank };
  }
  if (!trimmed.startsWith('/')) {
    return error('commands start with /. /help lists them.');
  }
  const body = trimmed.slice(1).trim();
  const splitAt = body.search(/\s/);
  const name = (splitAt === -1 ? body : body.slice(0, splitAt)).toLowerCase();
  const rest = splitAt === -1 ? '' : body.slice(splitAt).trim();
  const kind = lookupKind(name);
  if (kind === null) {
    return error(`unknown command /${name}. /help lists them.`);
  }
  return parseCommand(kind, rest);
}

function printHelp(): void {
  const lines = [
    '/as <name> <text>',
    '/media <name> [caption]',
    '/day <+n|-n>',
    '/time <ISO-8601 instant after 1970>',
    '/summary',
    '/members',
    '/help',
    '/quit',
    'A name is one word. Spelling that matches ignoring case is one member.',
    'Admin is an administrator. The prompt is the sim date.',
    '/as Maria !listo',
    '/media Maria !listo',
    'Only !listo records a day. Other group text is ignored.',
  ];
  for (const line of lines) {
    console.log(`sim: ${line}`);
  }
}

async function main(): Promise<void> {
  const timeZone = defaultTimeZone();
  const memberIdFor = createMemberIds();
  const adminId = memberIdFor('Admin');
  const config: Config = {
    groupId: GROUP_ID,
    adminIds: new Set([adminId]),
    defaultTimeZone: timeZone,
    summaryCron: '0 21 * * *',
    summaryTimeZone: timeZone,
    dataDir: ':memory:',
    databasePath: ':memory:',
    authDir: ':memory:',
    logLevel: 'error',
    alertWebhookUrl: null,
  };
  const clock = new SimClock();
  const database = openDatabase(':memory:');
  const transport = new BaileysLocalTransport();
  const logger = createLogger('error');
  const app = createApp({
    config,
    transport,
    clock,
    database,
    logger,
    enableScheduler: false,
  });
  let shownReplies = 0;

  function clockIsSendable(): boolean {
    if (Math.floor(clock.now().getTime() / 1000) > 0) {
      return true;
    }
    console.log('sim: the clock must be after 1970-01-01T00:00:01Z');
    return false;
  }

  function printReplies(): void {
    while (shownReplies < transport.sent.length) {
      const message = transport.sent[shownReplies];
      shownReplies += 1;
      if (message === undefined) {
        continue;
      }
      for (const line of message.text.split('\n')) {
        console.log(line === '' ? 'bot:' : `bot: ${line}`);
      }
    }
  }

  function printMembers(): void {
    const listed = createRepositories(database).members.list();
    if (listed.length === 0) {
      console.log('sim: no members yet');
      return;
    }
    for (const member of listed) {
      const role = config.adminIds.has(member.id) ? ' admin' : '';
      console.log(
        `sim: ${member.displayName} ${member.id} ${member.timeZone}${role}`,
      );
    }
  }

  async function execute(command: SimCommand): Promise<boolean> {
    switch (command.kind) {
      case SimCommandKind.As: {
        if (!clockIsSendable()) {
          return false;
        }
        await transport.receive({
          chatId: GROUP_ID,
          senderId: memberIdFor(command.name),
          senderName: command.name,
          text: command.text,
          sentAt: clock.now(),
        });
        return false;
      }
      case SimCommandKind.Media: {
        if (!clockIsSendable()) {
          return false;
        }
        await transport.receive({
          chatId: GROUP_ID,
          senderId: memberIdFor(command.name),
          senderName: command.name,
          text: command.caption,
          media: true,
          sentAt: clock.now(),
        });
        return false;
      }
      case SimCommandKind.Day: {
        clock.advanceDays(command.days);
        return false;
      }
      case SimCommandKind.Time: {
        clock.set(command.instant);
        return false;
      }
      case SimCommandKind.Summary: {
        await app.runSummaryNow();
        return false;
      }
      case SimCommandKind.Members: {
        printMembers();
        return false;
      }
      case SimCommandKind.Help: {
        printHelp();
        return false;
      }
      case SimCommandKind.Quit: {
        return true;
      }
      default: {
        const unreachable: never = command;
        return unreachable;
      }
    }
  }

  async function runRepl(): Promise<void> {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: process.stdin.isTTY,
    });

    function showPrompt(): void {
      const label = `${toLocalDate(clock.now(), config.defaultTimeZone)}>`;
      if (process.stdin.isTTY) {
        rl.setPrompt(`${label} `);
        rl.prompt();
        return;
      }
      console.log(label);
    }

    try {
      showPrompt();
      for await (const line of rl) {
        const parsed = parseLine(line);
        switch (parsed.kind) {
          case SimParseKind.Blank: {
            break;
          }
          case SimParseKind.Error: {
            console.log(`sim: ${parsed.message}`);
            break;
          }
          case SimParseKind.Command: {
            const quit = await execute(parsed.command);
            printReplies();
            if (quit) {
              return;
            }
            break;
          }
          default: {
            const unreachable: never = parsed;
            return unreachable;
          }
        }
        showPrompt();
      }
    } finally {
      rl.close();
    }
  }

  try {
    await app.start();
    await runRepl();
  } finally {
    try {
      await app.stop();
    } finally {
      database.close();
    }
  }
}

await main();
