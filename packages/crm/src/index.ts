/**
 * One CRM interface for Prepwon. FluentCRM implements it directly; HubSpot and
 * HighLevel implement it through Composio. Salesforce comes later.
 *
 * Prepwon stores only the CRM's contact id and reads the contact right before
 * each use. It writes only its own fields (keys starting `prepwon_`) and adds
 * notes; it never changes a contact's other fields, status or tags.
 */
export { FluentCrm, type FluentCrmOptions } from './fluentcrm.ts';
export * from './types.ts';
export { composioCrm, type ComposioCrmProvider, type ComposioTools, composioRunner, fieldLabel, HighLevelCrm, HubSpotCrm, type ToolRunner } from './composio.ts';
