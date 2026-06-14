module.exports = async () => {
  const detoxInternals = require("detox/internals");

  // Initialize Detox once before all tests (workerId: null means no worker is installed)
  await detoxInternals.init({
    workerId: null,
  });
};
