import {
  siteConfigSchema,
  siteIdSchema,
  type SiteConfig,
  type SiteConfigInput,
} from './site-schema.js';
import { SITES } from './sites.config.js';

export class SiteConfigError extends Error {
  override name = 'SiteConfigError';
}

/**
 * Validates a raw sites map and returns a lookup table.
 * Throws a single error listing every problem, so a broken config is easy to fix.
 */
export function parseSites(raw: Record<string, SiteConfigInput>): ReadonlyMap<string, SiteConfig> {
  const sites = new Map<string, SiteConfig>();
  const problems: string[] = [];

  for (const [id, entry] of Object.entries(raw)) {
    if (!siteIdSchema.safeParse(id).success) {
      problems.push(`"${id}": invalid site id (lowercase letters, digits and dashes)`);
      continue;
    }
    const result = siteConfigSchema.safeParse(entry);
    if (!result.success) {
      for (const issue of result.error.issues) {
        problems.push(`"${id}".${issue.path.join('.')}: ${issue.message}`);
      }
      continue;
    }
    sites.set(id, { ...result.data, id });
  }

  if (problems.length > 0) {
    throw new SiteConfigError(`Invalid sites.config.ts:\n  - ${problems.join('\n  - ')}`);
  }
  return sites;
}

let registry: ReadonlyMap<string, SiteConfig> | undefined;

function sites(): ReadonlyMap<string, SiteConfig> {
  registry ??= parseSites(SITES);
  return registry;
}

/** Returns the site for a `data-site-id`, or `undefined` if it is not registered. */
export function getSite(siteId: string): SiteConfig | undefined {
  return sites().get(siteId);
}

/** Every origin allowed by at least one site (deduplicated). */
export function getAllAllowedOrigins(): string[] {
  return [...new Set([...sites().values()].flatMap((site) => site.allowedOrigins))];
}
