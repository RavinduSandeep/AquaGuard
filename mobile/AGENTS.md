# AquaGuard mobile app

Expo / React Native app (Android, iOS, web) for the AquaGuard tank controller.
Read the root `CLAUDE.md` first: it holds the project-wide rules (README and
CHANGELOG updates, version numbers, safety constraints).

## Expo has changed: do not trust your training data

Expo ships breaking changes every SDK release. Before writing code that touches
an Expo, EAS, or React Native API, read the `expo` major version in
`package.json` and check the matching docs at
`https://docs.expo.dev/versions/v<major>.0.0/` (index: https://docs.expo.dev/llms.txt).

## Commands

```bash
npx expo install <package>  # always use this instead of npm install <package>
npx expo start              # dev server (scan the QR code with Expo Go)
npm run typecheck           # tsc --noEmit
npm test                    # unit tests for src/logic.ts
npx expo-doctor             # dependency and config checks
```

Run typecheck and tests before declaring a task done.

## Structure

- `App.tsx`: sign-in, device pairing, the saved list of units (switcher in
  `src/screens/Units.tsx`) and the navigation shell: a bottom bar on phones,
  a sidebar from 920 px wide. Five state-driven screens and no deep links,
  so Expo Router is deliberately not used.
- `src/logic.ts`: pure helpers (no React Native or Firebase imports) so they
  run under `node --test`. Put new testable logic here.
- `src/data.ts`: Firebase hooks and requests. `src/firebase.ts`: connection.
- `src/demo.ts`: simulated unit for demo mode. Every hook and request in
  `data.ts` branches to it when `demoActive()`; keep the two in step.
- `src/screens/`: one file per screen (Dashboard, Analytics, Automation,
  Activity, Settings), plus Schedule (filling times), Logbook, SystemDiagram
  and Units, which those screens show.
- `src/ui.tsx`: the design system. Colour, type, spacing, radius and motion
  tokens and every shared component. Screens take colours and sizes from
  here; do not hard-code new ones in a screen.
- `src/Tank.tsx`: the animated tank. `src/command.tsx`: `useCommand`, the one
  way a screen sends a request and shows the unit's answer.
- `src/Status.tsx`: the status pill, the red alarm strip and the status
  sheet. All three take their words and colour from `systemState` in
  `logic.ts`; change the rules there, with a test.
- `src/actions.ts`: the on-phone record of requests sent and the unit's
  answers. `sendCommand` writes to it; it must never hold the settings PIN.
- `src/version.ts`, the `version` in `package.json` and `app.json`: generated
  by `node ../scripts/sync-versions.mjs` from the root `versions.json`. Do not
  edit them by hand.

## Rules

- The app never controls the valve directly. It writes a request; the unit's
  SafetyManager decides. Show the unit's refusal reason to the user.
- Never show a level as current when the unit is offline or the reading is
  stale (`levelIsCurrent`).
- Never change what is shown because a request was sent. Show "waiting",
  then let the unit's next report change the screen.
- Red (`alarm`, tone `bad`) means one of three things only: this phone has
  no connection, the unit is silent, or the unit reports a fault. A unit
  asleep to save power is not red.
- Animation must stop under the reduced-motion setting (`useReducedMotion`).
- Only libraries that work in Expo Go (no custom native code), so the app can
  be run on a phone with no paid developer account.
- Do not create or edit `ios/` or `android/` by hand.
