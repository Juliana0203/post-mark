import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StampsProvider } from './src/context/StampsContext';
import { MainNavigator } from './src/navigation/MainNavigator';

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StampsProvider>
          <MainNavigator />
        </StampsProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
