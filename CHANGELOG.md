# Changelog

All notable product and engineering changes are tracked here.

## 2026-06-21

### Added

- Added `RELEASE_NOTES.md` for user-facing release summaries.
- Added superuser-only user reset/delete API and settings UI for repeatable signup and ZKID testing.
- Added Android ZKID biometric setup/reset flow in settings.
- Added native Android ZKID sign-in support.
- Added staging ZKID test-user seeding support.
- Added desktop verification-node menu and controls.
- Added Android and desktop verification-node settings surfaces.
- Added dedicated Android download page for staging APK installs.

### Changed

- Renamed Android package/application id to `co.iswi_linc.app`.
- Updated backend Play Integrity default package name to `co.iswi_linc.app`.
- Normalized Play Integrity nonce comparison to handle Base64URL encoding differences.
- Set Play Integrity cloud project configuration for Android staging.
- Updated Iswi-Linc branding across web, mobile, desktop, node explorer, icons, favicons, and copy.
- Updated staging chain URL usage to `staging-chain.iswi.co.za`.
- Updated node explorer title and metadata to Iswi-Linc branding.
- Updated Android staging node chain selection so staging builds target staging chain services.
- Moved Android release APK serving behind the dedicated download page instead of relying on the old public direct path.
- Ignored generated `graphify-out/` output and removed previously tracked Graphify artifacts from Git.

### Fixed

- Fixed ZKID login error messaging so users see actionable failures.
- Fixed missing ZKID audit table handling in the test seeder.
- Fixed Android biometric unlock requirement for ZKID login.
- Fixed desktop menu navigation by using IPC client-side routing.
- Fixed Android staging chain URL normalization.
- Fixed desktop/node branding and menu integration issues from the Iswi-Linc rename.

### Verification

- Staging backend health checks passed after deployment.
- `test:admin-user-reset` passed on staging.
- Android APK and AAB were rebuilt with package id `co.iswi_linc.app`.
- APK and AAB embedded Capacitor config were checked for the correct staging server URL and app id.

