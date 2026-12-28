/** The company a report is about. */
export interface CompanyContextType {
  /** As the company writes it, empty when not found. */
  companyName: string;
  /** The registrable domain of the company's website, e.g. example.com. */
  domain: string;
  /** The homepage, empty when not found. */
  website: string;
  /** What the company does, from its own pages; empty when not found. */
  description: string;
  /** 0 to 1: how sure we are that this is the company. */
  confidence: number;
}

type EnrichmentValue = string | number | boolean | string[];

/** One field's value with the evidence behind it. */
export interface EnrichmentResult {
  field: string;
  value: EnrichmentValue;
  confidence: number;
  source?: string;
  sourceContext?: { url: string; snippet: string }[];
  sourceCount?: number;
  corroboration?: {
    evidence: { value: EnrichmentValue; source_url: string; exact_text: string; confidence: number }[];
    sources_agree: boolean;
  };
}
