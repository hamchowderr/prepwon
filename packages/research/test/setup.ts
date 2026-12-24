/**
 * Loaded before every test file. Pins the environment so no test can reach
 * Firecrawl: the key is a stub the real service would reject.
 */
process.env.FIRECRAWL_API_KEY = 'stub';
// No pacing: a test that counts calls sets its own limit (test/firecrawl-pace.test.ts).
process.env.FIRECRAWL_RATE_PER_MIN = '0';
delete process.env.FIRECRAWL_API_URL;
