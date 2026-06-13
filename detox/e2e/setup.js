// This file runs BEFORE the test environment setup (because it's in setupFiles).
// It initializes detox so that detox.config is available when DetoxCircusEnvironment constructor runs.

const path = require("path");
const detoxInternals = require("detox/internals");

async function init() {
  const workerId = process.env.JEST_WORKER_ID || "w0";

  await detoxInternals.init({
    global: global,
    workerId: workerId,
  });
}

init();
