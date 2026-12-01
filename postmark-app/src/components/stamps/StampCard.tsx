import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Rect, Text as SvgText } from 'react-native-svg';
import { COLORS, FONTS } from '../../theme/tokens';
import { getStampDenomination } from '../../utils/stampDenomination';
import { StampPerforatedBorder, type PhotoRect } from './StampPerforatedBorder';

interface Props {
  imageUri: string;
  country: string;
  isoCountryCode?: string | null;
  width: number;
  /** Mantiene estable la denominación postal. */
  seed?: string;
}

export const STAMP_ASPECT = 1.32;

/** Calcula el rectángulo exacto de la fotografía dentro del marco perforado. */
export function getStampPhotoRect(width: number): PhotoRect {
  const margin = width * 0.1;
  return { x: margin, y: margin, width: width - margin * 2, height: width * 1.0 };
}

export const StampCard = memo(function StampCard({ imageUri, country, isoCountryCode, width, seed }: Props) {
  const height = width * STAMP_ASPECT;
  const margin = width * 0.1;
  const toothRadius = width * 0.026;
  const photo = useMemo(() => getStampPhotoRect(width), [width]);
  const label = `POSTMARK • ${country.toUpperCase()}`;
  const value = getStampDenomination(isoCountryCode, seed ?? country);
  const fontSize = Math.min(width * 0.055, (width * 0.56) / (label.length * 0.62));
  const baseline = photo.y + photo.height + (height - photo.y - photo.height) * 0.6;

  return (
    <View style={[styles.shadow, { width, height }]}>
      <StampPerforatedBorder
        width={width}
        height={height}
        toothRadius={toothRadius}
        toothSpacing={toothRadius * 2.67}
        imageUri={imageUri}
        photoRect={photo}
      >
        <Rect
          x={margin * 0.55}
          y={margin * 0.55}
          width={width - margin * 1.1}
          height={height - margin * 1.1}
          fill="none"
          stroke={COLORS.inkStamp}
          strokeWidth={1}
          opacity={0.55}
        />
        <SvgText x={margin} y={baseline} fill={COLORS.inkStamp} fontSize={fontSize} fontFamily={FONTS.serif} fontWeight="bold">
          {label}
        </SvgText>
        <SvgText x={width - margin} y={baseline} fill={COLORS.inkStamp} fontSize={fontSize * 1.25} fontFamily={FONTS.serif} fontWeight="bold" textAnchor="end">
          {value}
        </SvgText>
      </StampPerforatedBorder>
    </View>
  );
});

const styles = StyleSheet.create({
  shadow: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
  },
});
