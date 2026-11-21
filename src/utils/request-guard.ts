const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const SAFE_METHODS = new Set(["GET", "HEAD"]);
const FRAMED_ROUTES = ["/variant/", "/design-system/"];
const SANDBOX = "sandbox allow-scripts";
const FRAME_ANCESTORS = "frame-ancestors 'self'";
/**
 * A style preview is drawn from a DESIGN.md someone else may have written, so
 * it runs no script and reaches nothing but Google Fonts, even if a value
 * slipped past the checks that built it.
 */
const PREVIEW_POLICY = [
  "sandbox",
  "default-src 'none'",
  "style-src 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src data:",
  FRAME_ANCESTORS,
].join("; ");
const PERMISSIONS_POLICY = [
  "camera=()",
  "microphone=()",
  "geolocation=()",
  "display-capture=()",
  "payment=()",
  "usb=()",
  "serial=()",
  "hid=()",
  "midi=()",
  "bluetooth=()",
].join(", ");

export const isLocalHost = (host: string): boolean =>
  URL.canParse(`http://${host}`) &&
  LOCAL_HOSTS.has(new URL(`http://${host}`).hostname.toLowerCase());

/**
 * A page on another site can point its own domain at 127.0.0.1 and then talk
 * to this server as if it were same-origin, so the Host header has to name
 * this machine, and a change has to come from a page served under that host.
 */
export const isForeignOrigin = (origin: string, host: string): boolean => {
  if (!URL.canParse(origin)) return true;
  const parsed = new URL(origin);
  return (
    parsed.host.toLowerCase() !== host.toLowerCase() ||
    !isLocalHost(parsed.host)
  );
};

export const isRefusedRequest = (request: Request): boolean => {
  const host = request.headers.get("host");
  if (!host || !isLocalHost(host)) return true;

  const origin = request.headers.get("origin");
  return (
    !SAFE_METHODS.has(request.method) &&
    origin !== null &&
    isForeignOrigin(origin, host)
  );
};

export const applySecurityHeaders = (
  headers: Headers,
  pathname: string,
  fetchDest: string | null,
): void => {
  const framed = FRAMED_ROUTES.some((prefix) => pathname.startsWith(prefix));
  if (!framed) {
    headers.set("X-Frame-Options", "SAMEORIGIN");
    headers.set("Content-Security-Policy", FRAME_ANCESTORS);
  }
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "same-origin");
  headers.set("Permissions-Policy", PERMISSIONS_POLICY);
  if (pathname.startsWith("/variant/")) {
    headers.append("Vary", "Sec-Fetch-Dest");
    headers.set(
      "Content-Security-Policy",
      fetchDest === "document"
        ? `${SANDBOX}; ${FRAME_ANCESTORS}`
        : FRAME_ANCESTORS,
    );
  }
  if (pathname.startsWith("/design-system/")) {
    headers.set("Content-Security-Policy", PREVIEW_POLICY);
  }
};
