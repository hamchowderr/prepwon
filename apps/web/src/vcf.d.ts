declare module "vcf" {
  interface Property {
    /** The value as written; name parts and other lists are joined with ";". */
    valueOf(): string;
    encoding?: string;
  }
  export default class VCard {
    static parse(text: string): VCard[];
    get(key: string): Property | Property[] | undefined;
  }
}
