import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { yoga } from "./graphql/index.ts";
import { getHealth } from "./health.ts";

function sendJson(
  response: ServerResponse,
  statusCode: number,
  body: unknown,
): void {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
  });
  response.end(JSON.stringify(body));
}

async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const url = new URL(
    request.url ?? "/",
    `http://${request.headers.host ?? "localhost"}`,
  );

  if (url.pathname === "/graphql") {
    await yoga(request, response);
    return;
  }

  if (request.method === "GET" && url.pathname === "/health") {
    sendJson(response, 200, getHealth());
    return;
  }

  sendJson(response, 404, { error: "Not Found" });
}

export function createApp() {
  return createServer((request, response) => {
    handleRequest(request, response).catch((error: unknown) => {
      console.error("Request failed:", error);

      if (!response.headersSent) {
        sendJson(response, 500, { error: "Internal Server Error" });
        return;
      }

      response.end();
    });
  });
}
