import type { Client } from '@libsql/client';
import { orgLibrary } from '@prepwon/db';
import { LEVERS, matchPlaybook, mixQuestion, pickVariant } from '@prepwon/domain';

import type { FindPlaybook, Playbook } from './report/build.ts';

export { type OrgPlaybook, type OrgService, orgLibrary, playbookInput, playbookPatch, serviceInput, servicePatch } from '@prepwon/db';

/** The org's playbook for a researched industry, and the services it sells, for the report. */
export function libraryFinder(openOrgDb: (orgId: string) => Promise<Client>): FindPlaybook {
  return async (orgId, industry, kind) => {
    const lib = orgLibrary(await openOrgDb(orgId));
    const p = matchPlaybook(industry, await lib.playbooks());
    const services = (await lib.services()).map(({ id, name, lever, stage, price, monthly, templateId, does }) => ({ id, name, lever, stage, price, monthly, templateId, does }));
    const variants = p?.variants ?? [];
    const variant = !p || !kind ? null : 'siteText' in kind ? pickVariant(variants, industry, kind.siteText) : (variants.find((v) => v.name === kind.variant) ?? null);
    const sources = variant?.sources ?? p?.sources;
    const playbook: Playbook | null = p
      ? {
          name: p.name,
          values: variant?.values ?? p.numbers,
          sources,
          variant: variant?.name ?? null,
          askFirst: variant ? null : mixQuestion(variants),
          source: LEVERS.every((l) => sources?.[l]) ? 'Published figures' : 'Usual figures, some estimated',
        }
      : null;
    return { playbook, services };
  };
}
