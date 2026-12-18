import { asc } from "drizzle-orm";
import { db } from "../db/client.ts";
import { services } from "../db/schema.ts";
import { getHealth } from "../health.ts";

type ServiceRow = typeof services.$inferSelect;

export const resolvers = {
  Query: {
    health: getHealth,
    services: () => db.select().from(services).orderBy(asc(services.id)),
  },
  Service: {
    createdAt: (service: ServiceRow) => service.createdAt.toISOString(),
    updatedAt: (service: ServiceRow) => service.updatedAt.toISOString(),
  },
};
