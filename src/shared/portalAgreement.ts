/** True only when the compiled portal, the page's meta tag and the entry's marker all match. */
export function portalsAgree(
  compiled: string | null,
  stamped: string | null | undefined,
  marker: string,
): boolean {
  return Boolean(compiled) && compiled === stamped && marker === `dh-portal-marker:${compiled}`;
}
