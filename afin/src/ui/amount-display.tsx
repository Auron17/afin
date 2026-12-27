import { View } from 'react-native';
import { displayAmountText } from '@/domain/amount-input';
import { currencyLabel } from '@/domain/money';
import type { Currency } from '@/domain/types';
import { colors } from './theme';
import { Txt } from './txt';

interface AmountDisplayProps {
  text: string;
  currency: Currency;
}

export function AmountDisplay({ text, currency }: AmountDisplayProps) {
  const shown = displayAmountText(text);
  const size = shown.length > 11 ? 42 : shown.length > 8 ? 50 : 58;
  return (
    <View accessibilityLiveRegion="polite" style={{ height: 68, justifyContent: 'center' }}>
      <Txt size={size} weight="700" align="center" fit color={text ? colors.label : colors.chevron}>
        {shown}
        <Txt size={size * 0.42} weight="600" color={colors.secondary}> {currencyLabel(currency)}</Txt>
      </Txt>
    </View>
  );
}
