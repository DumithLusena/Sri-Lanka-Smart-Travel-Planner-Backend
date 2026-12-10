'use strict';

function mockRepository(name) {
  const actual = jest.requireActual(`../../src/repositories/${name}`);
  return Object.fromEntries(
    Object.entries(actual).map(([key, fn]) => [key, /^to[A-Z]/.test(key) ? fn : jest.fn()]),
  );
}

function mockDatabase() {
  return {
    query: async (sql) => {
      throw new Error(`Unmocked SQL in test: ${sql}`);
    },
    withTransaction: async (work) => work('fake-conn'),
    ping: async () => true,
    close: async () => {},
  };
}

module.exports = { mockRepository, mockDatabase };
