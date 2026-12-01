import { createApp } from "./app.ts";
import { config } from "./config.ts";

export function startServer() {
  const server = createApp();

  server.listen(config.port, config.host, () => {
    console.log(`Backend ready at http://${config.host}:${config.port}`);
  });

  return server;
}
