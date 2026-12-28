/** A notice as the bell shows it. */
export interface Notice {
  id: string;
  kind: string;
  text: string;
  link: string | null;
  createdAt: string;
  /** The member has not opened the notices since it arrived. */
  unread: boolean;
}

/** The number on the bell, or null when nothing is new. */
export function newCount(notices: Notice[]): string | null {
  const n = notices.filter((x) => x.unread).length;
  if (!n) return null;
  return n > 9 ? "9+" : String(n);
}
