# PACS

PACS (Power Access Control System) is an Expo Router / React Native project for an IoT power-access and electrical safety prototype. This workspace is on Expo SDK 58 (React Native 0.88), not SDK 54 as described in the original project brief. It is intentionally left on the installed SDK baseline; SDK 54 is not verified here.

## Current implementation

- Five navigation sections: Home, Monitoring, Reports, Alerts, and Settings. App pages remain in preview mode before Firebase setup; Login and Register are available from Settings and Account. Account data stays unavailable until Firebase is configured and a user is authorized.
- Firebase Authentication screens for welcome, login, registration, and password recovery.
- New accounts receive a server-created `PENDING_USER` profile and cannot open system screens until approved.
- Pending, rejected, suspended, authorized-user, and administrator routes are protected by live Firestore profile status.
- Administrators can approve, reject, suspend, and assign authorized-user or administrator access through callable Functions.
- Clear offline and unavailable states; no sensor values are shown as real without a source.
- Firebase modular JavaScript client configuration and email/password Auth service.
- Native Firebase Auth persistence uses AsyncStorage.
- Firestore rules deny client writes for readings, commands, logs, alerts, and settings.
- Callable Functions authorize admin role changes and device command requests. Commands stay `requested` until a trusted device identity confirms execution.
- Reports show period-filtered, server-recorded account sign-ins/outs, registration, password changes, access reviews, power-control, and risk-alert events with totals and timestamps. Sensor readings are not listed individually.
- Alerts include recent warning/critical risk events, captured measurements, open/reviewed status, and a server-authorized acknowledgement action. Acknowledging an alert records the review without clearing the underlying risk.
- Settings save the temperature unit and default Alerts view on the current device, show Firebase/device/recorded-reading readiness, and provide shortcuts to Alerts and Reports. Push notifications are not configured.
- Expo LocalAuthentication and SecureStore are installed. Biometric hardware verification requires a real Android device with an enrolled biometric.

Firebase credentials, ESP32 firmware/API details, admin provisioning, deployed Functions, remote reading ingestion, report charts, and export pipelines still need project-specific setup or implementation. No Android phone or ESP32 was available to verify this app in this workspace.

## Android preview

Install dependencies and start Expo:

```powershell
npm install
npx.cmd expo start
```

Install Expo Go on the Android phone and scan the QR code shown by the terminal. The phone and computer should be on the same Wi-Fi network. If LAN discovery fails, run:

```powershell
npx.cmd expo start --tunnel
```

The current UI and Firebase JavaScript SDK can be previewed in Expo Go. Custom Android Java modules or native React Native Firebase packages require an Expo development build and are not part of this Expo Go setup. Expo LocalAuthentication is included in Expo Go, but biometric behavior must be tested on a physical device.

## Firebase setup

1. Create a Firebase project and register a **Web app** in Project settings. The Firebase web config is the client config used by the modular JavaScript SDK; it is not an Admin credential.
2. In Authentication, enable **Email/Password**.
3. Create a **Cloud Firestore** database in production mode.
4. Configure Functions and deploy from a trusted development environment. Functions deployment may require the project's billing plan and a supported Node runtime.
5. Copy `.env.example` to `.env` and replace its placeholders with the values from the registered web app:

```powershell
Copy-Item .env.example .env
```

`.env` is ignored by Git. These `EXPO_PUBLIC_` values are public app configuration, not Admin credentials; never put a service account key in the mobile app.
6. Deploy rules, indexes, and functions with the Firebase CLI after selecting your project:

```powershell
firebase login
firebase use --add
firebase deploy --only firestore:rules,firestore:indexes,functions
```

7. Enable the Firebase Console email/password provider before registering a user. Registration creates only `PENDING_USER` / `PENDING` profiles through a callable Admin SDK function; client writes to the `users` collection are denied.
8. Deploy the Functions before using registration or administration. Provision the first admin from a trusted environment with Application Default Credentials after building the Functions package:

```powershell
cd functions
npm install
npm run build
gcloud auth application-default login
$env:GOOGLE_CLOUD_PROJECT = "your-firebase-project-id"
npm run bootstrap-admin -- administrator@example.com
```

The bootstrap command grants administrator access only to the explicitly supplied existing Auth account. Never put a service account file or Admin SDK key in the mobile app or ESP32 firmware. Once the first admin is provisioned, other users can be approved or assigned administrator access from the protected admin dashboard.
9. Device command acknowledgements require a Firebase Auth identity with a trusted `deviceId` custom claim. Device identity provisioning and the matching firmware protocol must be implemented and secured before using remote power control. The ESP32 remains responsible for all electrical safety interlocks.

Firebase client variables are public app configuration and are bundled into the client. Security comes from Firebase Auth, Security Rules, App Check, and trusted server-side authorization, not from hiding these values.

## Firestore collections

- `users/{uid}`: account profile and role mirror; Admin status is enforced by the `admin` custom claim.
- `devices/{deviceId}`: owner and authorized user IDs.
- `sensor_readings/{readingId}`: immutable device measurements; clients cannot write.
- `energy_summaries/{summaryId}`: server-generated period aggregates.
- `activity_logs/{activityId}` and `access_logs/{accessId}`: server-generated audit events.
- `device_commands/{commandId}`: server-created requests and trusted controller responses.
- `alerts/{alertId}`: server-generated warning/critical risk transitions from `esp32` and `cloud` readings, with measurement snapshots and acknowledgement status; demo readings do not create alerts.
- `app_settings/{settingId}`: server-managed settings such as electricity price.

Security rules are in `firestore.rules`; required compound indexes are in `firestore.indexes.json`. Deploy them before using a configured Firebase project.

## Local ESP32 and Java

This repository did not contain an existing ESP32 API configuration or firmware. The local protocol, endpoints, and authentication must match the ESP32 firmware before a client adapter can safely be implemented. Do not expose unauthenticated relay endpoints to the public internet.

Java is not needed for the current Android features: Expo modules already provide secure storage and device biometric prompts. Adding a custom Java bridge would require a local/native Expo development build and cannot run in Expo Go. Add Java only for a defined native capability that is unavailable through Expo modules.
