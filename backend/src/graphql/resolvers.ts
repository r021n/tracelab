import { asc, eq } from "drizzle-orm";
import { GraphQLError } from "graphql";
import { db } from "../db/client.ts";
import { services } from "../db/schema.ts";
import { getHealth } from "../health.ts";

type ServiceRow = typeof services.$inferSelect;

function serviceNotFound(id: string): GraphQLError {
  return new GraphQLError(`Service with id '${id}' not found.`, {
    extensions: {
      code: "SERVICE_NOT_FOUND",
      serviceId: id,
    },
  });
}

function parseServiceId(id: string): number | null {
  if (!/^[1-9]\d*$/.test(id)) {
    return null;
  }

  const value = Number(id);
  return Number.isSafeInteger(value) ? value : null;
}

async function getService(
  _parent: unknown,
  { id }: { id: string },
): Promise<ServiceRow> {
  const serviceId = parseServiceId(id);

  if (serviceId === null) {
    throw serviceNotFound(id);
  }

  const [service] = await db
    .select()
    .from(services)
    .where(eq(services.id, serviceId))
    .limit(1);

  if (!service) {
    throw serviceNotFound(id);
  }

  return service;
}

export const resolvers = {
  Query: {
    health: getHealth,
    services: () => db.select().from(services).orderBy(asc(services.id)),
    service: getService,
  },
  Service: {
    createdAt: (service: ServiceRow) => service.createdAt.toISOString(),
    updatedAt: (service: ServiceRow) => service.updatedAt.toISOString(),
  },
};
