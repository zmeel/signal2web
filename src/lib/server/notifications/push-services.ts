/** Where browsers have their notifications delivered: Google, Mozilla, Apple and Microsoft. */
const hosts = new Set([
  'fcm.googleapis.com',
  'jmt17.google.com',
  'updates.push.services.mozilla.com'
]);
const domains = ['.push.apple.com', '.notify.windows.com'];

/**
 * The browser says where to send notifications to. Without this check, a user could
 * make the server send requests to any address, such as one inside its own network.
 */
export function isPushService(endpoint: string): boolean {
  const url = URL.parse(endpoint);
  if (url?.protocol !== 'https:' || url.port || url.username || url.password) return false;
  return hosts.has(url.hostname) || domains.some((domain) => url.hostname.endsWith(domain));
}
