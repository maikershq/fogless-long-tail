/**
 * Official public address of Fogless. Override with NEXT_PUBLIC_SITE_URL for previews.
 *
 * Every absolute URL the site emits comes from here: canonicals, share cards, the sitemap, the MCP
 * endpoint in `/llms.txt`, sign-in redirects. The earlier hosts redirect to it at the proxy, so this
 * value is the only hostname the site ever advertises.
 */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://fogless.xyz';
