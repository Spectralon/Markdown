const path = require("path");

const WithEmitter = require("jest-environment-emit").default;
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

const detoxInternals = require("detox/internals");

class CustomDetoxEnvironment extends WithEmitter(NodeEnvironment) {
  constructor(config, context) {
    super(config, context);

    this.testPath = path.relative(process.cwd(), context.testPath);
    this.testEventListeners = [];

    this.handleTestEvent = this.handleTestEvent.bind(this);
    this.setup = this._wrapSetup(this.setup);
    this.teardown = this._wrapTeardown(this.teardown);

    // Register Detox listeners from node_modules
    this.registerListeners({
      DetoxCoreListener,
      DetoxInitErrorListener,
      DetoxPlatformFilterListener,
      REPLListener,
      SpecReporter,
      WorkerAssignReporter,
    });
  }

  async setup() {
    await super.setup();

    const detox = detoxInternals.clientApi;

    // Set expect BEFORE init so listeners can override it if needed
    this.global.expect = detox.expect;

    // Init detox - this sets up the worker with our global context
    await detox.init({
      global: this.global,
      workerId: process.env.JEST_WORKER_ID,
    });

    // CRITICAL FIX for Jest 30 + Detox 20: After detox.init(), also inject into Node's real global.
    // The testEnvironment sets __detox__ on this.global (VM context), but detox/index.js checks
    // Node's actual global. In Jest 30 with VM contexts, these are different objects.
    // We need to bridge the gap by setting it on both.
    const realGlobal = global;
    if (!realGlobal.__detox__) {
      realGlobal.__detox__ = {
        clientApi: require("detox"),
        internalsApi: require("detox/internals"),
      };
    }

    // Set defaults for pilot
    detox.worker.pilot.setDefaults({
      testContext: {
        getCurrentTestFilePath: () => path.resolve(this.testPath),
      },
    });

    // EXPLICITLY expose all Detox globals to this.global (Jest's test scope)
    this.global.device = detox.device;
    this.global.element = detox.element;
    this.global.by = detox.by;
    this.global.waitFor = detox.waitFor;
    this.global.pilot = detox.pilot;
    this.global.REPL = detox.REPL;
    this.global.detox = detox;

    // Add matchers to expect - wrap in try/catch and store reference
    try {
      const addMatchers = require("detox/build/utils/add-matchers");
      if (typeof addMatchers === "function") {
        addMatchers(this.global.expect);
      }
    } catch (e) {
      // Matchainers might already be added by DetoxCoreListener
    }

    // Store detox reference for teardown
    this._detox = detox;
  }

  async teardown() {
    try {
      if (this._detox) {
        await this._detox.cleanup();
      }
    } finally {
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

  registerListeners(map) {
    for (const Listener of Object.values(map)) {
      this.testEventListeners.push(new Listener({ env: this }));
    }
  }

  _wrapSetup(fn) {
    const _setup = fn.bind(this);
    return async () => {
      await _setup();
    };
  }

  _wrapTeardown(fn) {
    const _teardown = fn.bind(this);
    return async () => {
      try {
        await _teardown();
      } catch (e) {
        // Ignore teardown errors during test suite failure
        console.error("Teardown error:", e.message);
      }
    };
  }
}

module.exports = CustomDetoxEnvironment;
