import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { packSchema } from '../lib/game/packs';
import type { QuestionPack } from '../lib/game/types';

/** Reads and validates every pack at startup, so a bad file fails the deploy. */
export async function loadPacks(directory: string): Promise<QuestionPack[]> {
  const files = (await readdir(directory)).filter((file) => file.endsWith('.json')).sort();
  const packs = await Promise.all(
    files.map(async (file) => {
      const parsed = packSchema.safeParse(JSON.parse(await readFile(path.join(directory, file), 'utf8')));
      if (!parsed.success) {
        const problems = parsed.error.issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`);
        throw new Error(`Invalid question pack ${file}:\n${problems.join('\n')}`);
      }
      return parsed.data;
    }),
  );
  if (packs.length === 0) throw new Error(`No question packs found in ${directory}`);
  return packs;
}
