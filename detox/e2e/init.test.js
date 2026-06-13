describe("init", () => {
  it("should launch app and show root view", async () => {
    await expect(element(by.id("app-root"))).toBeVisible();
  });

  it("should initialize device properly", async () => {
    const adbName = device.adbName;
    console.log(`ADB Name: ${adbName}`);
    if (!adbName) {
      throw new Error("ADB Name is undefined");
    }

    const devices = await device.adb.getConnectedDevices();
    console.log(`Connected Devices: ${JSON.stringify(devices)}`);
    if (!devices.includes(adbName)) {
      throw new Error(`Device ${adbName} is not connected`);
    }
  });
});
