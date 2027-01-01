import { createRequestHandler } from "react-router";
// Imported up front, not on first use, so that loading the app counts as
// start-up time and not as part of a visitor's 10 ms of CPU.
import * as build from "virtual:react-router/server-build";

const handleRequest = createRequestHandler(build, import.meta.env.MODE);

export default {
  fetch(request: Request) {
    return handleRequest(request);
  },
};
