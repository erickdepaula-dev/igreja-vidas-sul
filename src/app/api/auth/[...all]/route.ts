import { toNextJsHandler } from "better-auth/next-js";
import { obterAuth } from "@/lib/servidor";

const handler = (request: Request) => obterAuth().handler(request);

export const { GET, POST } = toNextJsHandler(handler);
