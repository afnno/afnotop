// afno.top - HTTPS enforcement + security headers in front of static assets.
import { errorPage } from "./error-page.js";
const CSP =
  "default-src 'self'; " +
  "script-src 'self' 'unsafe-inline'; " +
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
  "font-src https://fonts.gstatic.com; " +
  "img-src 'self' data:; " +
  "frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

function errorResponse(status, host) {
  return new Response(errorPage({ status, host }), {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === "http:") {
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }
    const host = url.hostname;
    // Wildcard route: any subdomain that isn't handled by another Worker lands here.
    if (host !== "afno.top" && host.endsWith(".afno.top")) {
      return new Response(
        errorPage({
          status: 404,
          host,
          title: "Unknown subdomain",
          message: "This subdomain does not exist... yet. Or it escaped. Subdomains are sneaky like that."
        }),
        { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
      );
    }
    const res = await env.ASSETS.fetch(request);
    if (res.status === 404) return errorResponse(404, host);
    const out = new Response(res.body, res);
    out.headers.set("X-Content-Type-Options", "nosniff");
    out.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    out.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    out.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    out.headers.set("Content-Security-Policy", CSP);
    return out;
  }
};
