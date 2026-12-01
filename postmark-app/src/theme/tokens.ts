import { Platform } from 'react-native';

export const COLORS = {
  paper: '#FDFBF7',
  paperStamp: '#FAF7F2',
  paperExport: '#FAF7EE',
  paperPostcard: '#F6F1E7',
  paperPassport: '#F4EEDD',
  paperMap: '#E8E4DA',
  paperLightOnDark: '#F2EDE3',
  paperHintOnDark: '#CFC8BA',
  white: '#FFFFFF',

  ink: '#1F1F1F',
  inkDark: '#2B2724',
  inkStamp: '#3A3633',
  inkPostmark: '#262422',
  inkCustoms: '#2B2622',
  inkBody: '#5A5A5A',
  inkSecondary: '#6B6459',
  inkMuted: '#8A8174',
  inkPlaceholder: '#A39B8E',
  inkNote: '#1A365D',

  border: '#B9B0A0',
  borderExport: '#D9D1BF',

  crimson: '#8B1E2D',
  routeTerracotta: '#8B3A3A',
  airmailNavy: '#1B2A5C',
  airmailBurgundy: '#7A1F2B',

  darkStage: '#141312',
  overlayBar: 'rgba(31,31,31,0.45)',
  overlayLight: 'rgba(242,237,227,0.12)',
  overlayLightStrong: 'rgba(242,237,227,0.16)',
  overlayLightMid: 'rgba(242,237,227,0.14)',
  overlayLightSubtle: 'rgba(242,237,227,0.1)',
  overlayToast: 'rgba(242,237,227,0.95)',
  overlayTabBar: 'rgba(253,251,247,0.94)',
  overlayBanner: 'rgba(253,251,247,0.95)',
  overlayChip: 'rgba(246,241,231,0.9)',
} as const;

export const FONTS = {
  serif: Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' }) ?? 'serif',
  mono: Platform.select({ ios: 'Courier', android: 'monospace', default: 'monospace' }) ?? 'monospace',
  handwriting: 'Caveat_500Medium',
  editorial: 'Marcellus_400Regular',
} as const;
