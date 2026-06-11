const detox = require("detox");
const adapter = require("detox/runners/jest/adapter");

jest.setTimeout(300000);
expect.addSnapshotSerializer(require("detox/build/utils/index.js"));

require("detox/add-matchers");

beforeAll(async () => {
  await adapter.beforeAll();
});

beforeEach(async () => {
  await adapter.beforeEach();
});

afterEach(async () => {
  await adapter.afterEach();
});

afterAll(async () => {
  await adapter.afterAll();
});
