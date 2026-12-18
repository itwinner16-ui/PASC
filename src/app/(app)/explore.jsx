// This screen has been retired — it was an Expo starter placeholder with no PACS content.
// The tab is hidden in app-tabs.jsx (href: null) so it is never shown to users.
// Expo Router still requires the file to exist since it is listed in the tab navigator.
import { Redirect } from 'expo-router';
export default function ExploreScreen() {
  return <Redirect href="/" />;
}
