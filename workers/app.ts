import { createRequestHandler } from "react-router";
// Imported up front, not on first use, so that loading the app counts as
// start-up time and not as part of a visitor's 10 ms of CPU.
import * as build from "virtual:react-router/server-build";
import { HOST } from "../app/lib/site";

const handleRequest = createRequestHandler(build, import.meta.env.MODE);

export default {
  async fetch(request: Request) {
    const url = new URL(request.url);
    // The old address, and www, lead to the site's own domain.
    if (url.hostname === `www.${HOST}` || url.hostname.endsWith(".workers.dev")) {
      url.hostname = HOST;
      return Response.redirect(url.href, 302);
    }
    const answer = await handleRequest(request);
    const response = new Response(answer.body, answer); // A copy, because headers can be read-only.
    // No other site may show this one in a frame, and shared caches may not keep pages.
    response.headers.set("content-security-policy", "frame-ancestors 'none'");
    response.headers.set("x-content-type-options", "nosniff");
    if (!response.headers.has("cache-control")) response.headers.set("cache-control", "private, no-cache");
    return response;
  },
};
