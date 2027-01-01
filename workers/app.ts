import { createRequestHandler } from "react-router";
// Imported up front, not on first use, so that loading the app counts as
// start-up time and not as part of a visitor's 10 ms of CPU.
import * as build from "virtual:react-router/server-build";
import { HOST } from "../app/lib/site";

const handleRequest = createRequestHandler(build, import.meta.env.MODE);

export default {
  fetch(request: Request) {
    const url = new URL(request.url);
    // The old address, and www, lead to the site's own domain.
    if (url.hostname === `www.${HOST}` || url.hostname.endsWith(".workers.dev")) {
      url.hostname = HOST;
      return Response.redirect(url.href, 302);
    }
    return handleRequest(request);
  },
};
