export const typeDefs = /* GraphQL */ `
  type Health {
    status: String!
    service: String!
  }

  type Query {
    health: Health!
  }
`;
