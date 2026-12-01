import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { FontsProvider } from './src/context/FontsContext';
import { StampsProvider } from './src/context/StampsContext';
import { MainNavigator } from './src/navigation/MainNavigator';

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <FontsProvider>
          <StampsProvider>
            <MainNavigator />
          </StampsProvider>
        </FontsProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
