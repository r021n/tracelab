import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_PORT = 4000;
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function parsePort(value: string | undefined): number {
  const port = Number(value ?? DEFAULT_PORT);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid port: ${value}`);
  }

  return port;
}

export const config = {
  host: process.env.HOST ?? "127.0.0.1",
  port: parsePort(process.env.PORT),
  dbFile: process.env.DATABASE_URL ?? resolve(backendRoot, "tracelab.db"),
} as const;
