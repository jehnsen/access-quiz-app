import { z } from 'zod';

/** "https://a.com, https://b.com/" as a list of exact origins. */
const originList = z.string().transform((value, context) =>
  value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      if (/^https?:\/\//i.test(entry) && URL.canParse(entry)) return new URL(entry).origin;
      context.addIssue({ code: 'custom', message: `"${entry}" is not an address like https://example.com` });
      return z.NEVER;
    }),
);

const configSchema = z.object({
  PORT: z.coerce.number().int().min(0).max(65_535).default(3000),
  HOST: z.string().min(1).default('0.0.0.0'),
  MAX_ROOMS: z.coerce.number().int().min(1).default(500),
  MAX_PLAYERS_PER_ROOM: z.coerce.number().int().min(1).max(200).default(50),
  ALLOWED_ORIGINS: originList.default([]),
  /** Where players and their results are kept. `:memory:` forgets them on every restart. */
  DATABASE_PATH: z.string().min(1).default('storage/quizgc.db'),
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
