import type {
  ExcusedDaysRepository,
  MembersRepository,
  SubmissionsRepository,
} from '../types/repository-types.js';
import type { AppDatabase } from './client.js';
import { createExcusedDaysRepository } from './repositories/excused-days-repository.js';
import { createMembersRepository } from './repositories/members-repository.js';
import { createSubmissionsRepository } from './repositories/submissions-repository.js';

export interface Repositories {
  members: MembersRepository;
  submissions: SubmissionsRepository;
  excusedDays: ExcusedDaysRepository;
}

export function createRepositories(database: AppDatabase): Repositories {
  return {
    members: createMembersRepository(database),
    submissions: createSubmissionsRepository(database),
    excusedDays: createExcusedDaysRepository(database),
  };
}
