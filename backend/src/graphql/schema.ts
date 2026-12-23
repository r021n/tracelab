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

  input CreateServiceInput {
    name: String!
    description: String!
    status: ServiceStatus = operational
  }

  input UpdateServiceInput {
    name: String
    description: String
    status: ServiceStatus
  }

  type Query {
    health: Health!
    services: [Service!]!
    service(id: ID!): Service
  }

  type Mutation {
    createService(input: CreateServiceInput!): Service!
    updateService(id: ID!, input: UpdateServiceInput!): Service!
  }
`;
