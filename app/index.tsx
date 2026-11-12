import { Redirect } from 'expo-router';
import { useStore } from '../lib/store';

export default function Index() {
  const { state } = useStore();
  if (state.role === 'doctor') return <Redirect href="/doctor" />;
  return <Redirect href={state.profile.onboarded ? '/(tabs)' : '/onboarding/welcome'} />;
}
