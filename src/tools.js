// tools.afno.top - HTTPS enforcement + security headers in front of static assets.
// CSP is looser here: tools load pdf-lib/pdf.js/onnx from jsDelivr and run WASM.
import { errorPage } from "./error-page.js";
const CSP =
  "default-src 'self'; " +
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.jsdelivr.net; " +
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
  "font-src https://fonts.gstatic.com; " +
  "img-src 'self' data: blob:; " +
  "media-src 'self' blob:; " +
  "connect-src 'self' https:; " +
  "worker-src 'self' blob: https://cdn.jsdelivr.net; " +
  "frame-src blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === "http:") {
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }
    const res = await env.ASSETS.fetch(request);
    if (res.status === 404) {
      return new Response(errorPage({ status: 404, host: url.hostname }), {
        status: 404,
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
      });
    }
    const out = new Response(res.body, res);
    out.headers.set("X-Content-Type-Options", "nosniff");
    out.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    out.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    out.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    out.headers.set("Content-Security-Policy", CSP);
    return out;
  }
};
