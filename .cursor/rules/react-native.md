# React Native Android Development Rules

## General
- Always use TypeScript strict mode.
- Prefer functional components with Hooks over Class components.
- Use `react-native-safe-area-context` for handling notches and safe areas on Android.

## Performance (Android Specific)
- For long lists, ALWAYS use `FlatList` instead of `ScrollView`.
- Implement `getItemLayout` in FlatLists for better scrolling performance.
- Use `removeClippedSubviews={true}` on ScrollView containers if possible.
- Ensure Hermes engine is enabled in `android/app/build.gradle`.

## State Management
- Prefer Zustand or React Context over Redux for simple apps to reduce boilerplate.
- Keep state close to where it's used (local state).

## UI/UX
- Use responsive layouts that adapt to different Android screen densities.
- Handle dark mode automatically using `useColorScheme` from react-native.