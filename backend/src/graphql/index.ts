import { createSchema, createYoga } from "graphql-yoga";
import { resolvers } from "./resolvers.ts";
import { typeDefs } from "./schema.ts";

const schema = createSchema({ typeDefs, resolvers });

export const yoga = createYoga({
  schema,
  graphqlEndpoint: "/graphql",
  graphiql: true,
});
