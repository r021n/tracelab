export const typeDefs = /* GraphQL */ `
  type Health {
    status: String!
    service: String!
  }

  enum ServiceStatus {
    operational
    degraded
    down
  }

  type Service {
    id: ID!
    name: String!
    description: String!
    status: ServiceStatus!
    createdAt: String!
    updatedAt: String!
  }

  type Query {
    health: Health!
    services: [Service!]!
    service(id: ID!): Service
  }
`;
