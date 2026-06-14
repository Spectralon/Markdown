module.exports = async () => {
  const detoxInternals = require("detox/internals");

  // Clean up Detox once after all tests
  await detoxInternals.cleanup();
};
