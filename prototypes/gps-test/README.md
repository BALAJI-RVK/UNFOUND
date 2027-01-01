# Campus Location Lab

Standalone, local experiment for smartphone location behavior. No packages, external maps, analytics or server storage are used. The browser keeps samples in memory until reset, a new run or page close. Export downloads only aggregate measurements and test settings, without coordinates or individual samples.

## Windows desktop

Use Node.js 18 or later. From PowerShell in the repository root run

```powershell
Set-Location .\prototypes\gps-test
node --test .\geo.test.cjs
node .\server.cjs
```

Open http://localhost:8080 in your browser. Keep the terminal open. Choose **Simulated location** for a synthetic desktop run, or **Device GPS** and press Start to request permission. Stop ends monitoring early. The collection timer starts at the first fix. Reset clears the current measurements. Press Ctrl+C in the terminal to stop the server.

## Android over USB

Use Chrome on Android and a trusted Windows computer with Android SDK Platform Tools (adb) already available. Enable USB debugging on your own device only if you choose to, and authorize that computer on the phone. This grants the computer debugging access. No public server or tunnel is needed.

1. Start the lab server on Windows as above.
2. Connect the phone by USB. In a second PowerShell window run

   ```powershell
   adb devices
   adb reverse tcp:8080 tcp:8080
   ```

3. Open http://localhost:8080 in Chrome **on the phone**. Android forwards that local port over USB to the Windows server. Loopback is a potentially trustworthy browser context, enabling geolocation on supported Chrome versions.
4. Select Device GPS, choose the environment and duration, then press Start and grant location permission if comfortable. Stand still for drift measurements. Set the reference when needed and adjust the radius from 5 to 100 m.
5. Export results after stopping. Repeat in different environments. When finished run `adb reverse --remove tcp:8080`, stop the server and disconnect the phone. Revoke debugging authorization or disable USB debugging on the phone if no longer needed.

If adb lists multiple devices, use `adb -s DEVICE_SERIAL reverse tcp:8080 tcp:8080` for the intended device. If the phone cannot load the page, check the USB authorization and that the server is running. If geolocation is blocked, check Chrome site permission and Android location availability. An ordinary LAN HTTP address is generally not a secure context. A trusted HTTPS setup is another option if already available; do not bypass certificate warnings.

## Interpretation

Device-reported accuracy is an estimate in meters, not surveyed error. Drift is distance from the first fix, useful when standing still. The reference can be changed independently of drift. Inside means the entire reported uncertainty circle fits within the zone. Outside means it does not intersect the zone. Other cases are uncertain. The plot uses a local distance and bearing projection and scales to fit. The simulated mode uses synthetic positions near zero latitude and longitude and does not test real GPS.

Browser updates may be irregular or stop in the background. Device permission and high accuracy are requests, not guarantees. The browser may use its own location provider, which can involve platform network services. The lab itself sends no location data to the server or external services. A surveyed reference and field protocol are needed to measure absolute error.
