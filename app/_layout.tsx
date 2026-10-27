import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import '../lib/care'; // registers the notification handler
import { StoreProvider } from '../lib/store';
import { colors } from '../lib/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShadowVisible: false,
            headerStyle: { backgroundColor: '#fff' },
            headerTintColor: colors.text,
            headerTitleStyle: { fontWeight: '600' },
            headerBackTitle: 'Back',
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="triage" options={{ gestureEnabled: false }} />
          <Stack.Screen name="report/[id]" options={{ title: 'Clinical Report' }} />
          <Stack.Screen name="call/[id]" options={{ headerShown: false, animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="pharmacy/[rxId]" options={{ title: 'Order Medicines' }} />
          <Stack.Screen name="order/[id]" options={{ title: 'Delivery' }} />
          <Stack.Screen name="emergency" options={{ headerShown: false, animation: 'fade' }} />
        </Stack>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
