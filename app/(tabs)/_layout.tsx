import { Tabs } from 'expo-router';
import { TabBar } from '../../components/TabBar';
import { tabTransition } from '../../lib/transitions';

// Home sits in the middle of the bar but is still the tab the app opens on.
export const unstable_settings = { anchor: 'index' };

export default function TabsLayout() {
  return (
    // Home renders as the raised center button (see TabBar).
    <Tabs backBehavior="initialRoute" tabBar={props => <TabBar {...props} />} screenOptions={{ headerShown: false, ...tabTransition }}>
      <Tabs.Screen name="care" options={{ title: 'Care' }} />
      <Tabs.Screen name="orders" options={{ title: 'Orders' }} />
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="insurance" options={{ title: 'Insurance' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
