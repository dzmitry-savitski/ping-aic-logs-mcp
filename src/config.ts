import { config } from 'dotenv';
import { z } from 'zod';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Load .env file from project root
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');
config({ path: join(projectRoot, '.env') });

const configSchema = z.object({
  PING_AIC_TENANT_URL: z
    .string()
    .url('PING_AIC_TENANT_URL must be a valid URL')
    .refine(
      (url) => url.startsWith('https://'),
      'PING_AIC_TENANT_URL must use HTTPS'
    ),
  PING_AIC_API_KEY: z
    .string()
    .min(1, 'PING_AIC_API_KEY is required'),
  PING_AIC_API_SECRET: z
    .string()
    .min(1, 'PING_AIC_API_SECRET is required'),
});

export type Config = z.infer<typeof configSchema>;

function loadConfig(): Config {
  const result = configSchema.safeParse({
    PING_AIC_TENANT_URL: process.env.PING_AIC_TENANT_URL,
    PING_AIC_API_KEY: process.env.PING_AIC_API_KEY,
    PING_AIC_API_SECRET: process.env.PING_AIC_API_SECRET,
  });

  if (!result.success) {
    const errors = result.error.issues
      .map((e) => `  - ${e.path.join('.')}: ${e.message}`)
      .join('\n');
    throw new Error(
      `Invalid configuration. Check your .env file:\n${errors}`
    );
  }

  return result.data;
}

export const appConfig = loadConfig();
