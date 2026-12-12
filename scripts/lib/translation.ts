import type { PortfolioContent } from '../../src/shared/content-schema.js';

/**
 * Which parts of the portfolio content are prose that should be translated.
 *
 * Deliberately NOT translated: the owner's name, company / institution /
 * project / certification names, technologies and skills, dates, URLs and
 * emails. Those are proper nouns or identifiers, and changing them would make
 * the translated page disagree with the original (and with the assistant).
 */

/** Stable id → source text, e.g. "experience.0.highlights.1" → "Led the migration…". */
export type TranslationUnits = Record<string, string>;

type Visitor = (path: string, value: string, set: (next: string) => void) => void;

function visitTranslatable(content: PortfolioContent, visit: Visitor): void {
  const field = <T extends object, K extends keyof T>(obj: T, key: K, path: string) => {
    const value = obj[key];
    if (typeof value === 'string' && value.trim()) {
      visit(path, value, (next) => {
        obj[key] = next as T[K];
      });
    }
  };
  const list = (items: string[], path: string) => {
    items.forEach((value, i) =>
      visit(`${path}.${i}`, value, (next) => {
        items[i] = next;
      }),
    );
  };

  const { profile } = content;
  field(profile, 'headline', 'profile.headline');
  field(profile, 'summary', 'profile.summary');
  field(profile, 'location', 'profile.location');
  field(profile, 'availability', 'profile.availability');

  content.experience.forEach((job, i) => {
    field(job, 'role', `experience.${i}.role`);
    field(job, 'location', `experience.${i}.location`);
    field(job, 'summary', `experience.${i}.summary`);
    list(job.highlights, `experience.${i}.highlights`);
  });

  content.education.forEach((edu, i) => {
    field(edu, 'degree', `education.${i}.degree`);
    field(edu, 'summary', `education.${i}.summary`);
  });

  content.projects.forEach((project, i) => {
    field(project, 'description', `projects.${i}.description`);
    field(project, 'role', `projects.${i}.role`);
    list(project.highlights, `projects.${i}.highlights`);
    project.links.forEach((link, j) => field(link, 'label', `projects.${i}.links.${j}.label`));
  });

  content.skills.forEach((group, i) => field(group, 'category', `skills.${i}.category`));

  content.languages.forEach((lang, i) => {
    field(lang, 'language', `languages.${i}.language`);
    field(lang, 'level', `languages.${i}.level`);
  });

  content.contact.other.forEach((link, i) => field(link, 'label', `contact.other.${i}.label`));

  content.faqs.forEach((faq, i) => {
    field(faq, 'question', `faqs.${i}.question`);
    field(faq, 'answer', `faqs.${i}.answer`);
  });
}

export function collectTranslationUnits(content: PortfolioContent): TranslationUnits {
  const units: TranslationUnits = {};
  visitTranslatable(content, (path, value) => {
    units[path] = value;
  });
  return units;
}

/**
 * Returns a copy of `content` with every unit replaced by its translation.
 * Throws if a unit is missing, so a partial translation is never written.
 */
export function applyTranslations(
  content: PortfolioContent,
  translations: TranslationUnits,
): PortfolioContent {
  const copy = structuredClone(content);
  const missing: string[] = [];
  visitTranslatable(copy, (path, _value, set) => {
    const translated = translations[path];
    if (typeof translated === 'string' && translated.trim()) set(translated.trim());
    else missing.push(path);
  });
  if (missing.length > 0) {
    throw new Error(`Missing translations for: ${missing.join(', ')}`);
  }
  return copy;
}
