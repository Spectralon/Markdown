const path = require("path");
const resolveFrom = require("resolve-from");
const maybeNodeEnvironment = require(
  resolveFrom(process.cwd(), "jest-environment-node"),
);
const NodeEnvironment = maybeNodeEnvironment.default || maybeNodeEnvironment;

class CustomDetoxEnvironment extends NodeEnvironment {
  constructor(config, context) {
    super(config, context);
    this.testPath = path.relative(process.cwd(), context.testPath);
    this._detoxInitialized = false;
    this.handleTestEvent = this.handleTestEvent.bind(this);
  }

  async setup() {
    await super.setup();

    const detoxInternals = require("detox/internals");
    const workerId = process.env.JEST_WORKER_ID || "1";

    // Check if detox was already initialized by globalSetup
    if (detoxInternals.getStatus() === "inactive") {
      await detoxInternals.init({
        global: this.global,
        workerId: workerId,
      });
    } else {
      // Detox was already initialized by globalSetup, just install worker
      await detoxInternals.installWorker({
        global: this.global,
        workerId: workerId,
      });
    }

    this._detoxInitialized = true;

    // Expose globals on the Jest VM context's global object
    const detox = require("detox");
    this.global.device = detox.device;
    this.global.element = detox.element;
    this.global.by = detox.by;
    this.global.waitFor = detox.waitFor;
    this.global.pilot = detox.pilot;
    this.global.REPL = detox.REPL;
    this.global.detox = detox;

    // Add matchers to expect
    try {
      const addMatchers = require("detox/build/utils/add-matchers");
      if (typeof addMatchers === "function") {
        addMatchers(this.global.expect);
      }
    } catch (e) {}
  }

  async teardown() {
    // Clear detox globals first to prevent funpermaproxy from accessing worker during Jest cleanup
    if (this._detoxInitialized) {
      const detox = require("detox");
      this.global.device = undefined;
      this.global.element = undefined;
      this.global.by = undefined;
      this.global.waitFor = undefined;
      this.global.pilot = undefined;
      this.global.REPL = undefined;
      this.global.detox = undefined;

      try {
        await detox.cleanup();
      } catch (e) {}
    }

    await super.teardown();
  }

  handleTestEvent(event, state) {}
}

module.exports = CustomDetoxEnvironment;
