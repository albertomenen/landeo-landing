/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";
import { support } from "./support";

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    // Keep one canonical origin so PKCE cookies and callback state are created on
    // the same host. Existing www callbacks remain valid while old email links expire.
    if (url.hostname === "www.getlandeo.com" && url.pathname !== "/auth/callback") {
      url.hostname = "getlandeo.com";
      return Response.redirect(url.toString(), 308);
    }
    if (url.pathname === "/api/support" || url.pathname === "/api/support/telegram") return support(request, env);

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
    }

    // The hosting proxy in front of this worker drops CF-IPCountry, so pass the
    // visitor's country on from Cloudflare's own request metadata.
    const country = (request as Request & { cf?: { country?: unknown } }).cf?.country;
    if (typeof country === "string" && country) {
      const headers = new Headers(request.headers);
      headers.set("x-landeo-country", country);
      request = new Request(request, { headers });
    }

    return handler.fetch(request, env, ctx);
  },
};

export default worker;
