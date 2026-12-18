# PACS

PACS (Power Access Control System) is an Expo Router / React Native project for an IoT power-access and electrical safety prototype. This workspace is on Expo SDK 58 (React Native 0.88), not SDK 54 as described in the original project brief. It is intentionally left on the installed SDK baseline; SDK 54 is not verified here.

## Current implementation

- Five navigation sections: Home, Monitoring, Reports, Alerts, and Settings. Protected PACS features require Supabase authentication and an approved profile; Login and Register are available from the Welcome flow.
- Supabase email/password authentication screens for welcome, login, registration, and password recovery.
- New accounts receive a trigger-created `PENDING_USER` profile linked to the Auth UUID and cannot open system screens until approved.
- Pending, rejected, suspended, authorized-user, and administrator routes are protected by live Firestore profile status.
- Administrators can approve, reject, suspend, and assign authorized-user or administrator access through callable Functions.
- Clear offline and unavailable states; no sensor values are shown as real without a source.
- A single Supabase JavaScript client with AsyncStorage-backed native session persistence.
- Firestore rules deny client writes for readings, commands, logs, alerts, and settings.
- Callable Functions authorize admin role changes and device command requests. Commands stay `requested` until a trusted device identity confirms execution.
- Reports show period-filtered, server-recorded account sign-ins/outs, registration, password changes, access reviews, power-control, and risk-alert events with totals and timestamps. Sensor readings are not listed individually.
- Alerts include recent warning/critical risk events, captured measurements, open/reviewed status, and a server-authorized acknowledgement action. Acknowledging an alert records the review without clearing the underlying risk.
- Settings save the temperature unit and default Alerts view on the current device, show Supabase/device/recorded-reading readiness, and provide shortcuts to Alerts and Reports. Push notifications are not configured.
- Expo LocalAuthentication and SecureStore are installed. Biometric hardware verification requires a real Android device with an enrolled biometric.

Supabase migrations and Edge Functions, administrator provisioning, ESP32 firmware/API details, remote reading ingestion, report charts, and export pipelines still need project-specific setup or implementation. No Android phone or ESP32 was available to verify this app in this workspace.

## Supabase Access PIN rollout

The Access Control screen uses a separate 4–8 digit Access PIN. The PIN hash and persistent failed-attempt lockout are managed by PostgreSQL; the app never writes the PIN to local storage or auth metadata. PIN recovery and biometric enrollment require PACS account-password reauthentication. Power ON requires a valid PIN or an enrolled, device-biometric-protected credential. Power OFF still requires an approved account and active device permission, but no Access PIN.

The Access Requests admin screen reads assignment options through the admin-checked `assign-device-permission` Edge Function. Direct assignments and request approvals are stored in `device_permissions`; the Access Control screen reads that table to show assigned devices. PIN status, PIN changes, recovery, biometric enrollment, and power-operation verification use the `manage-access-pin` and `verify-power-operation` Edge Functions.

To connect a Supabase project:

1. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in the ignored local `.env` file. The `.env.example` file shows the required public variables.
2. In the Supabase SQL Editor, apply `supabase/schema.sql`, `supabase/migrations/auth_user_profile_trigger.sql`, `supabase/migrations/fix_rls_policies.sql`, `supabase/migrations/acknowledge_power_command.sql`, `supabase/migrations/device_access_system.sql`, `supabase/migrations/access_request_secure_submission.sql`, `supabase/migrations/access_attempt_auth_method.sql`, and `supabase/migrations/access_pin_management.sql` in that order. Review each SQL file before applying it to an existing project.
   The profile migration creates a protected `auth.users` trigger that inserts exactly one `public.users` row with the same UUID. It preserves existing profiles and backfills only missing profiles; it does not depend on a client session or an Edge Function.
   The `device_access_system.sql` migration creates the access tables, including `electrical_devices` and `device_permissions`, and adds `electrical_devices.controller_device_id` to link an access-controlled device to its existing `public.devices` telemetry record. It inserts no sample devices and reloads the PostgREST schema cache. Register real devices and set this mapping from Admin → Manage Devices. If the app reports `PGRST205` for `public.electrical_devices`, this migration has not been applied to the configured project (or the cache has not refreshed). `access_request_secure_submission.sql` removes direct client inserts: access requests must use the authenticated `submit-access-request` Edge Function, which independently verifies the submitted PIN or enrolled biometric credential before checking account approval, socket visibility, duplicate requests, and active permissions.
3. From a trusted development environment, link the Supabase CLI to the project, then deploy the access functions. The `manage-access-pin` and `submit-access-request` source directories must be deployed to the same project configured in the app; a Function 404 means the deployed target is missing that function or the app is pointed at a different project.

   The repository includes `scripts/deploy-supabase-access.ps1`; it reads the project reference from `EXPO_PUBLIC_SUPABASE_URL` and deploys the two Access Edge Functions:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\deploy-supabase-access.ps1
   ```

   The CLI may ask you to sign in. It does not apply SQL migrations or store credentials in the app. Do not use the service-role key in `.env`.

   ```powershell
   supabase link --project-ref <PROJECT_REF>
   supabase functions deploy manage-access-pin
   supabase functions deploy verify-power-operation
   supabase functions deploy submit-access-request
   supabase functions deploy review-access-request
   supabase functions deploy revoke-device-permission
   supabase functions deploy assign-device-permission
   supabase functions deploy acknowledgePowerCommand
   supabase functions deploy createElectricalRiskAlert
   ```

4. Ensure the `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in the app's local `.env` point to this same project. Add `smartpacs://login` and `smartpacs://reset-password` to Supabase Auth's allowed redirect URLs for native builds. Expo Go uses a changing development URL; allow its current URL during development or use a development build. A `PGRST205` table error or a 404 for an Edge Function usually means the app and deployment target differ. If a column or relationship is missing from the schema cache, re-run the relevant idempotent migration and execute `notify pgrst, 'reload schema';` in that project's SQL Editor.
5. Configure `SUPABASE_ANON_KEY` for Access PIN account reauthentication and `SUPABASE_DATABASE_WEBHOOK_SECRET` for the database webhook used by `createElectricalRiskAlert`. For example, set the Edge Function secret with `supabase secrets set SUPABASE_ANON_KEY=<PROJECT_ANON_KEY> --project-ref <PROJECT_REF>`. Configure the Supabase Database Webhook to send the webhook secret in the `x-webhook-secret` header. Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Never put the service-role key or webhook secret in the mobile app or `.env`.

PIN tables have RLS enabled and revoke direct access from `anon` and `authenticated`; only service-role database functions can read or mutate PIN hashes and biometric credential hashes. User-facing authorization reads are scoped to the authenticated user's own permission and usage-log rows. Never expose the service-role key to the app.

The SQL and functions are source files only; **they have not been applied or deployed to a remote Supabase project from this workspace**. The Access page lists active `socket` rows from `electrical_devices`, verifies a configured PIN through `manage-access-pin`, and submits a pending request through `submit-access-request`. The request function independently re-verifies the PIN, or checks the enrolled credential protected by the phone's biometric prompt, before inserting. Expo LocalAuthentication checks fingerprint hardware/enrollment and performs the fingerprint check; phones without an enrolled fingerprint can use the PIN. The local biometric result alone is not trusted by the server, and neither PIN nor fingerprint grants device permission or activates a relay. The device-details request form retains its reason and optional duration fields, then continues through this same Access Control verification and submission flow. Phone biometric-protected SecureStore operations require a native build; browser and unsupported devices should use the Access PIN. The AS608 card remains a separate hardware integration point and is not activated by this mobile Access page.

### Access page smoke test

1. Apply the SQL files in the order above and deploy `manage-access-pin` and `submit-access-request` to the project named in the app's local `.env`.
2. Confirm an approved PACS account has at least one active `electrical_devices` row with `device_type = 'socket'`; verify the row is public or owned by the account, and confirm the Access page can load it.
3. Set or recover an Access PIN. Select a socket, enter the PIN on the keypad, and verify. Confirm the PIN appears only as masked dots and incorrect attempts eventually show the server lockout message.
4. On an Android phone with fingerprint hardware and an enrolled fingerprint, enable fingerprint authorization from the existing security settings if needed. Authenticate in the Fingerprint section; cancel or fail either native prompt and verify the PIN path remains available. On a device without fingerprint enrollment, confirm the UI shows the PIN fallback.
5. After selecting a socket and successfully verifying PIN or enrolled fingerprint, press **Request Access**. Confirm one pending row appears in `access_requests` and the app shows a success state. Try again for the same socket and confirm the server reports the existing request or permission rather than creating a duplicate. Requests submitted directly without a PIN or registered biometric credential should be rejected.
6. Confirm the request is visible to an administrator for review. Approval should create/update `device_permissions`; neither PIN nor fingerprint success should activate a relay. Verify relay decisions remain controlled by the ESP32's independent electrical safety checks.

The Access Control page records server-verified authorization attempts, including the selected authentication method, in `device_usage_logs`. Power-on safety readings use the administrator-configured `electrical_devices.controller_device_id` relationship to `public.devices`. The current `verify-power-operation` function deliberately does not dispatch a relay command (`controllerStatus: not_dispatched`), and the legacy `requestPowerCommand` endpoint returns HTTP 410. No firmware command-polling or authenticated ESP32 command protocol is implemented here; an authorization result is not proof that a relay changed state.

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

The current UI and Supabase JavaScript client can be previewed in Expo Go. Custom Android Java modules require an Expo development build and are not part of this Expo Go setup. Expo LocalAuthentication is included in Expo Go, but biometric behavior must be tested on a physical device.

## Legacy Firebase setup (not used by the current application)

> The current app uses Supabase Authentication and PostgreSQL. Do not follow these historical Firebase instructions for PACS registration or login.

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

## Legacy Firestore collections (not used by the current application)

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
