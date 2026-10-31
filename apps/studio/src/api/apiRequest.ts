/** Whether a request is for the API of this origin (`/api/…`). */
export function isApiRequest(url: string, origin: string): boolean {
  const target = new URL(url, origin);
  return target.origin === origin && target.pathname.startsWith('/api/');
}
