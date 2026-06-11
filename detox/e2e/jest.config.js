module.exports = {
  testRunner: "jest-circus",
  rootDir: "..",
  testMatch: ["<rootDir>/e2e/**/*.test.js"],
  transformIgnorePatterns: [
    "node_modules/(?!(jest-)?@?(react|react-native).*|expo|expo-*|@expo-*|expo-router|@expo-*)",
  ],
  transform: {
    "^.+\\.(t|j)s$": [
      "@swc/jest",
      {
        jsc: {
          parser: {
            syntax: "typescript",
            decorators: true,
          },
          transform: {
            decoratorMetadata: true,
          },
          target: "es2021",
        },
        module: {
          type: "commonjs",
        },
      },
    ],
  },
  testTimeout: 120000,
  testEnvironment: "node",
  setupFilesAfterEnv: ["<rootDir>/e2e/setup.js"],
};
