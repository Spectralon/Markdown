const path = require("path");

const resolveFrom = require("resolve-from");
const maybeNodeEnvironment = require(
  resolveFrom(process.cwd(), "jest-environment-node"),
);
const NodeEnvironment = maybeNodeEnvironment.default || maybeNodeEnvironment;

// Use Detox's built-in listeners from node_modules/detox
const {
  DetoxCoreListener,
  DetoxInitErrorListener,
  DetoxPlatformFilterListener,
  REPLListener,
  SpecReporter,
  WorkerAssignReporter,
} = require("detox/runners/jest/testEnvironment/listeners");

class CustomDetoxEnvironment extends NodeEnvironment {
  constructor(config, context) {
    super(config, context);

    this.testPath = path.relative(process.cwd(), context.testPath);
    this.testEventListeners = [];

    // Register Detox listeners - pass `this` (the env) as `{ env }` to each listener constructor
    const listenerContext = { env: this };
    for (const [name, Listener] of Object.entries({
      DetoxCoreListener,
      DetoxInitErrorListener,
      DetoxPlatformFilterListener,
      REPLListener,
      SpecReporter,
      WorkerAssignReporter,
    })) {
      this.testEventListeners.push(new Listener(listenerContext));
    }

    // Bind handleTestEvent after super() completes
    this.handleTestEvent = this.handleTestEvent.bind(this);
  }

  async setup() {
    await super.setup();

    // CRITICAL: Initialize detox worker in THIS global context BEFORE anything else
    // This sets up global['__detox__'] which makes the detox module return the initialized instance
    const detoxInternals = require("detox/internals");
    await detoxInternals.init({
      global: this.global,
      workerId: process.env.JEST_WORKER_ID,
    });

    // After init, get the initialized detox instance - it will now use global['__detox__']
    const detox = require("detox");

    // Expose all Detox globals to this.global (Jest's test scope)
    this.global.device = detox.device;
    this.global.element = detox.element;
    this.global.by = detox.by;
    this.global.waitFor = detox.waitFor;
    this.global.pilot = detox.pilot;
    this.global.REPL = detox.REPL;
    this.global.detox = detox;

    // Also set on globalThis for Node-level access (Detox internals may reference these)
    const realGlobal = globalThis;
    realGlobal.device = detox.device;
    realGlobal.element = detox.element;
    realGlobal.by = detox.by;
    realGlobal.waitFor = detox.waitFor;
    realGlobal.pilot = detox.pilot;
    realGlobal.REPL = detox.REPL;
    realGlobal.detox = detox;

    // Add matchers to expect
    try {
      const addMatchers = require("detox/build/utils/add-matchers");
      if (typeof addMatchers === "function") {
        addMatchers(this.global.expect);
      }
    } catch (e) {
      // Matchers might already be added by DetoxCoreListener.setup()
    }

    // Store reference for teardown
    this._detox = detox;
  }

  async teardown() {
    try {
      if (this._detox) {
        const detoxInternals = require("detox/internals");
        await detoxInternals.cleanup();
      }
    } finally {
      // Call super.teardown last to ensure proper cleanup order
      await super.teardown();
    }
  }

  handleTestEvent(event, state) {
    return Promise.all(
      this.testEventListeners.map((listener) => {
        const fn = listener[event.name];
        if (fn) {
          return fn.call(listener, event, state);
        }
      }),
    );
  }
}

module.exports = CustomDetoxEnvironment;
