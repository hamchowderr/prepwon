/** Rows a list shows at a time, so a long one does not stretch its page. */
export const PAGE_SIZE = 5;

/** The rows on one page of a list. `asked` comes from the address, so anything that is not a page we have gives the nearest one. */
export function pageOf<T>(rows: T[], asked: string | undefined) {
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(asked)) || 1));
  const start = (page - 1) * PAGE_SIZE;
  return { rows: rows.slice(start, start + PAGE_SIZE), page, pages, from: start + 1, to: Math.min(rows.length, start + PAGE_SIZE), total: rows.length };
}
