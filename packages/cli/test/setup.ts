/** Runs around every test file (vitest `setupFiles`): temp folders go when the file ends. */
import { afterAll } from 'vitest';
import { removeTempDirs } from './fake-project.ts';

afterAll(removeTempDirs);
