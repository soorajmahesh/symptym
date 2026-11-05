import { useFonts } from 'expo-font';
import type { ReactNode } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { LogBox } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import '../lib/care'; // registers the notification handler
import { IntroGate } from '../components/HeroIntro';
import { StoreProvider, useStore } from '../lib/store';
import { colors } from '../lib/theme';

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
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="dark" />
        <FirstLaunchIntro>
          <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: colors.white } }}>
            <Stack.Screen name="index" options={{ animation: 'none' }} />
            <Stack.Screen name="onboarding/welcome" options={{ animation: 'fade' }} />
            <Stack.Screen name="onboarding/loading" options={{ animation: 'fade', gestureEnabled: false }} />
            {/* Loading → Home is a soft fade reveal, like the design's zoom-fade. */}
            <Stack.Screen name="(tabs)" options={{ animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="triage" options={{ animation: 'fade_from_bottom', gestureEnabled: false }} />
            <Stack.Screen name="call/[id]" options={{ animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="emergency" options={{ animation: 'fade' }} />
          </Stack>
        </FirstLaunchIntro>
      </StoreProvider>
    </SafeAreaProvider>
  );
}

// Plays the hero intro over the app on first launch; returning users skip it.
function FirstLaunchIntro({ children }: { children: ReactNode }) {
  const { state } = useStore();
  return <IntroGate skip={state.profile.onboarded}>{children}</IntroGate>;
}
