import type { Client } from '@libsql/client';
import { orgLibrary } from '@prepwon/db';
import { LEVERS, matchPlaybook } from '@prepwon/domain';

import type { FindPlaybook, Playbook } from './report/build.ts';

export { type OrgPlaybook, type OrgService, orgLibrary, playbookInput, playbookPatch, serviceInput, servicePatch } from '@prepwon/db';

/** The org's playbook for a researched industry, and the services it sells, for the report. */
export function libraryFinder(openOrgDb: (orgId: string) => Promise<Client>): FindPlaybook {
  return async (orgId, industry) => {
    const lib = orgLibrary(await openOrgDb(orgId));
    const p = matchPlaybook(industry, await lib.playbooks());
    const services = (await lib.services()).map(({ id, name, lever, stage, price }) => ({ id, name, lever, stage, price }));
    const playbook: Playbook | null = p
      ? {
          name: p.name,
          values: p.numbers,
          source: LEVERS.every((l) => p.sources[l]) ? 'Published figures' : 'Usual figures, some estimated',
        }
      : null;
    return { playbook, services };
  };
}
