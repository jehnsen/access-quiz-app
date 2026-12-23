import { z } from 'zod';

const configSchema = z.object({
  PORT: z.coerce.number().int().min(0).max(65_535).default(3000),
  HOST: z.string().min(1).default('0.0.0.0'),
  MAX_ROOMS: z.coerce.number().int().min(1).default(500),
  MAX_PLAYERS_PER_ROOM: z.coerce.number().int().min(1).max(200).default(50),
});

export type Config = z.output<typeof configSchema>;

/** Empty variables count as unset, as they do in most .env files. */
export function readConfig(env: Record<string, string | undefined>): Config {
  const present = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ''));
  const parsed = configSchema.safeParse(present);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment settings:\n${problems.join('\n')}`);
  }
  return parsed.data;
}
