import { Caveat_500Medium } from '@expo-google-fonts/caveat';
import { Marcellus_400Regular } from '@expo-google-fonts/marcellus';
import { useFonts } from 'expo-font';
import { createContext, useContext, type ReactNode } from 'react';

const FontsContext = createContext(false);

/** Carga las tipografías personalizadas una sola vez en la raíz de la aplicación. */
export function FontsProvider({ children }: { children: ReactNode }) {
  const [fontsLoaded] = useFonts({ Caveat_500Medium, Marcellus_400Regular });
  return <FontsContext.Provider value={fontsLoaded}>{children}</FontsContext.Provider>;
}

export function useAppFonts(): boolean {
  return useContext(FontsContext);
}
