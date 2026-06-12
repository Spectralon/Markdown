// This file runs AFTER the testEnvironment setup() has completed.
// At this point, detox.init() has already been called by DetoxCircusEnvironment.setup(),
// which sets global['__detox__'] on this.global (the VM context).
//
// CRITICAL FIX for Jest 30 + Detox 20: In Jest 30 with VM contexts, the testEnvironment's
// this.global is a different object than Node's actual global. When test files call
// require('detox'), it checks Node's real global['__detox__'], which doesn't exist yet.
//
// We need to bridge the gap by copying __detox__ from the VM context to Node's real global.

const detox = require("detox");

// Check if we have a DetoxPrimaryContext (worker already initialized)
if (global.__detox__) {
  // Already set on Node's actual global - nothing to do
} else {
  // The testEnvironment set __detox__ on this.global, but not on Node's real global.
  // We need to manually bridge the gap by creating a new primary context reference.
  const realGlobal = global;

  // Check if detox is actually working (primary context)
  try {
    // Try to access device - if it works, we're in primary context
    const testDevice = detox.device;
    if (testDevice) {
      // We have a valid device reference from primary context
      realGlobal.__detox__ = {
        clientApi: detox,
        internalsApi: require("detox/internals"),
      };

      // Expose globals to Node's actual global too
      realGlobal.device = detox.device;
      realGlobal.element = detox.element;
      realGlobal.by = detox.by;
      realGlobal.waitFor = detox.waitFor;
      realGlobal.pilot = detox.pilot;
      realGlobal.REPL = detox.REPL;
      realGlobal.detox = detox;
      realGlobal.expect = detox.expect;
    } else {
      // Detox is not initialized properly - this shouldn't happen with proper testEnvironment
      throw new Error(
        "Detox device is undefined. Make sure testEnvironment is set to 'detox/runners/jest/testEnvironment'",
      );
    }
  } catch (e) {
    if (e.message.includes("Detox worker instance has not been installed")) {
      // We're in a secondary context - this shouldn't happen with single-worker setup
      throw new Error(
        "Detox worker not initialized. This usually means Jest 30 VM contexts are isolating the detox globals.\n" +
          "Make sure you're using Detox 20+ with Jest 30+ and the testEnvironment is set correctly.",
      );
    }
    throw e;
  }
}
