/**
 * One CRM interface for Prepwon. FluentCRM implements it here; GoHighLevel,
 * HubSpot and Salesforce (through Composio) implement the same interface later.
 *
 * Prepwon stores only the CRM's contact id and reads the contact right before
 * each use. It writes only its own fields (keys starting `prepwon_`) and adds
 * notes; it never changes a contact's other fields, status or tags.
 */
export { FluentCrm, type FluentCrmOptions } from './fluentcrm.ts';
export * from './types.ts';
