import { getHealth } from "../health.ts";

export const resolvers = {
  Query: {
    health: getHealth,
  },
};
