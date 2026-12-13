import type {
  AliasesRepository,
  ExcusedDaysRepository,
  MembersRepository,
  SubmissionsRepository,
} from '../types/repository-types.js';
import type { AppDatabase } from './client.js';
import { createAliasesRepository } from './repositories/aliases-repository.js';
import { createExcusedDaysRepository } from './repositories/excused-days-repository.js';
import { createMembersRepository } from './repositories/members-repository.js';
import { createSubmissionsRepository } from './repositories/submissions-repository.js';

export interface Repositories {
  members: MembersRepository;
  aliases: AliasesRepository;
  submissions: SubmissionsRepository;
  excusedDays: ExcusedDaysRepository;
}

export function createRepositories(database: AppDatabase): Repositories {
  const aliases = createAliasesRepository(database);
  return {
    members: createMembersRepository(database, aliases),
    aliases,
    submissions: createSubmissionsRepository(database),
    excusedDays: createExcusedDaysRepository(database),
  };
}
