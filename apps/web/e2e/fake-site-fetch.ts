/** A company's website in browser tests: every request goes to the stand-in, which plays the site named in the address. */
export const siteFetch: typeof fetch = (input, init) => {
  const url = new URL(String(input));
  return fetch(`${process.env.PREPWON_API_URL}/__site/${url.host}${url.pathname}${url.search}`, init);
};
