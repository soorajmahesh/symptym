import { useFonts } from 'expo-font';
import type { ReactNode } from 'react';
import { Stack } from 'expo-router/js-stack';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import { LogBox } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import '../lib/care'; // registers the notification handler
import { IntroGate } from '../components/HeroIntro';
import { PortalProvider } from '../components/Motion';
import { StoreProvider, useStore } from '../lib/store';
import { colors } from '../lib/theme';
import { transitions } from '../lib/transitions';

// React Native's shadow performance tips flood the in-app warning popup; they
// still print in the Metro terminal.
LogBox.ignoreLogs(['(ADVICE)']);

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    'Jakarta-Regular': require('../assets/fonts/PlusJakartaSans-Regular.ttf'),
    'Jakarta-Medium': require('../assets/fonts/PlusJakartaSans-Medium.ttf'),
    'Jakarta-SemiBold': require('../assets/fonts/PlusJakartaSans-SemiBold.ttf'),
    'Jakarta-Bold': require('../assets/fonts/PlusJakartaSans-Bold.ttf'),
    'Jakarta-ExtraBold': require('../assets/fonts/PlusJakartaSans-ExtraBold.ttf'),
  });
  if (!fontsLoaded) return null;

  return (
    // The dark backdrop shows around a screen while it's pushed back during a transition.
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.navy900 }}>
      <SafeAreaProvider>
        <StoreProvider>
          <StatusBar style="dark" />
          <FirstLaunchIntro>
            <PortalProvider>
            <Stack
              screenOptions={({ route }) => ({
                headerShown: false,
                cardStyle: { backgroundColor: colors.white },
                // Onboarding steps flow into each other; everything else pushes with depth.
                ...(route.name.startsWith('onboarding/') ? transitions.flow : transitions.depth),
              })}
            >
              <Stack.Screen name="index" options={{ animation: 'none' }} />
              <Stack.Screen name="onboarding/welcome" options={transitions.fade} />
              <Stack.Screen name="onboarding/loading" options={transitions.fade} />
              <Stack.Screen name="(tabs)" options={transitions.fade} />
              <Stack.Screen name="doctor/index" options={transitions.fade} />
              {/* The intake opens through a portal (components/Motion.tsx) that hides the push, so it only fades. */}
              <Stack.Screen name="triage" options={transitions.fade} />
              {/* Immersive moments zoom in. */}
              <Stack.Screen name="call/[id]" options={transitions.zoom} />
              <Stack.Screen name="doctor/call/[id]" options={transitions.zoom} />
              <Stack.Screen name="emergency" options={transitions.zoom} />
            </Stack>
            </PortalProvider>
          </FirstLaunchIntro>
        </StoreProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

// Plays the hero intro over the app on first launch; returning users skip it.
function FirstLaunchIntro({ children }: { children: ReactNode }) {
  const { state } = useStore();
  return <IntroGate skip={state.profile.onboarded}>{children}</IntroGate>;
}
