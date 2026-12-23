/**
 * One CRM interface for Prepwon. FluentCRM implements it directly; HubSpot,
 * HighLevel and Salesforce implement it through Composio.
 *
 * Prepwon stores only the CRM's contact id and reads the contact right before
 * each use. It writes only its own fields (keys starting `prepwon_`) and adds
 * notes; it never changes a contact's other fields, status or tags.
 */
export { FluentCrm, type FluentCrmOptions } from './fluentcrm.ts';
export * from './types.ts';
export { composioCrm, type ComposioCrmProvider, type ComposioTools, composioRunner, fieldLabel, HighLevelCrm, HubSpotCrm, SalesforceCrm, type ToolRunner } from './composio.ts';
export { type HighLevelAccess, highLevelAccess, type HighLevelTools, installedSubAccounts, type SubAccount } from './highlevel-access.ts';
export { openAccess, sealAccess } from './access-seal.ts';
export { acceptFluentCrm, approvalLink, FluentCrmError, type FluentCrmProblem, type FluentCrmSite, readFluentCrmSite, revokeFluentCrm, siteAddress } from './fluentcrm-connect.ts';
export { isPublicAddress, isPublicUrl, publicFetch, publicLookup } from './public-fetch.ts';
