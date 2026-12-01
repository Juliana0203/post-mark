This is an Expo/React Native mobile application (`postmark-app/`). Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json` (currently Expo SDK 57).
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions.

## Commands

```bash
npx expo install <package>  # ALWAYS use instead of npm add — resolves SDK-compatible versions
npm start                   # start the Expo dev server
npm run typecheck           # strict TypeScript check (tsc --noEmit)
npm run lint                # ESLint with eslint-config-expo
npm test                    # Jest unit tests (jest-expo)
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run `npm run typecheck`, `npm run lint`, and `npm test` before declaring any task done.

## Architecture & Conventions

- **Navigation**: State-based floating tab navigator in `src/navigation/MainNavigator.tsx` (`camera` | `passport` | `map`) + fullscreen `Modal` for `PostcardViewerScreen`. Only the active tab is mounted to avoid keeping camera/map active in the background.
- **Global state & providers**: `App.tsx` mounts `GestureHandlerRootView`, `SafeAreaProvider`, `FontsProvider` (`src/context/FontsContext.tsx`), and `StampsProvider` (`src/context/StampsContext.tsx`). Use `useStamps()` for reading/mutating stamps and `useAppFonts()` for custom font readiness.
- **Domain types**: Single source of truth in `src/types/stamp.ts` (`StampItem`, `StampPatch`, `DraftStamp`, `PendingCapture`, `PostmarkStyle`, `StampLocation`). Do not duplicate domain types inside components.
- **Design tokens & constants**: Centralize colors and cross-platform fonts in `src/theme/tokens.ts` (`COLORS`, `FONTS`) and location fallbacks in `src/constants/location.ts`.
- **Layering**: `src/components/` must never import from `src/screens/`.
- **Animations & SVG**: Use `react-native-reanimated` 4 as the single animation engine (use `SharedValue.set(...)` where needed to satisfy React Compiler ESLint rules) and always generate SVG `<Mask>` / `<ClipPath>` / `<Path>` IDs with React `useId()`.
- **Images**: `storageService.saveStamp` generates a 400 px JPEG `thumbnailUri` via `expo-image-manipulator`. Use `stamp.thumbnailUri ?? stamp.imageUri` in list/map views and full-res `stamp.imageUri` in the postcard viewer and export canvas.

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`npx eas-cli@latest build`, `submit`, `update`) — no local Xcode or Android Studio required.

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code not bundled in Expo Go, the app needs a development build: `npx expo run:ios|android` locally, or `npx eas-cli@latest build --profile development`.
- Prefer recommended Expo modules over third-party libraries.
