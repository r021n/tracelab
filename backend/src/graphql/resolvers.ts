import { asc, eq } from "drizzle-orm";
import { GraphQLError } from "graphql";
import { db } from "../db/client.ts";
import { services, type ServiceStatus } from "../db/schema.ts";
import { getHealth } from "../health.ts";

type ServiceRow = typeof services.$inferSelect;

type CreateServiceInput = {
  name: string;
  description: string;
  status: ServiceStatus;
};

type UpdateServiceInput = {
  name?: string | null;
  description?: string | null;
  status?: ServiceStatus | null;
};

type ServiceChanges = Partial<
  Pick<ServiceRow, "name" | "description" | "status">
>;

const NAME_MAX_LENGTH = 100;
const DESCRIPTION_MAX_LENGTH = 500;

function validationError(field: string, message: string): GraphQLError {
  return new GraphQLError(message, {
    extensions: { code: "BAD_USER_INPUT", field },
  });
}

function validateCreateServiceInput(
  input: CreateServiceInput,
): CreateServiceInput {
  const name = input.name.trim();
  const description = input.description.trim();

  if (name.length === 0) {
    throw validationError("name", "Name is required.");
  }

  if (name.length > NAME_MAX_LENGTH) {
    throw validationError(
      "name",
      `Name must be at most ${NAME_MAX_LENGTH} characters.`,
    );
  }

  if (description.length === 0) {
    throw validationError("description", "Description is required.");
  }

  if (description.length > DESCRIPTION_MAX_LENGTH) {
    throw validationError(
      "description",
      `Description must be at most ${DESCRIPTION_MAX_LENGTH} characters.`,
    );
  }

  return { name, description, status: input.status };
}

function isUniqueConstraintError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const candidate = error as { code?: unknown; cause?: unknown };

  if (candidate.code === "SQLITE_CONSTRAINT_UNIQUE") {
    return true;
  }

  return isUniqueConstraintError(candidate.cause);
}

async function createService(
  _parent: unknown,
  { input }: { input: CreateServiceInput },
): Promise<ServiceRow> {
  const service = validateCreateServiceInput(input);

  try {
    const [created] = await db.insert(services).values(service).returning();

    if (!created) {
      throw new Error("Service insert did not return a row.");
    }

    return created;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new GraphQLError(
        `Service with name ${service.name} already exists.`,
        {
          extensions: {
            code: "SERVICE_NAME_TAKEN",
            field: "name",
            name: service.name,
          },
        },
      );
    }

    throw error;
  }
}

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
  Mutation: {
    createService,
  },
  Service: {
    createdAt: (service: ServiceRow) => service.createdAt.toISOString(),
    updatedAt: (service: ServiceRow) => service.updatedAt.toISOString(),
  },
};
