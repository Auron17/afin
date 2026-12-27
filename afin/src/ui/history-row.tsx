import { formatShort } from '@/domain/money';
import type { Category } from '@/domain/types';
import type { HistoryItem } from '@/services/entry-service';
import { Avatar, Tile } from './icon';
import { Row } from './list';
import { colors } from './theme';

interface HistoryRowProps {
  item: HistoryItem;
  category: Category | undefined;
  onPress: () => void;
}

const lower = (text: string | null): string => (text ? text.charAt(0).toLowerCase() + text.slice(1) : '');
const joined = (...parts: (string | null)[]): string => parts.filter(Boolean).join(', ');

const amountOf = (item: HistoryItem, signed = false): string =>
  formatShort(item.amountMinor, item.currency, { signed });

/** "komissiya 1 000, keshbek 500" */
const extras = (item: HistoryItem): string | null =>
  joined(item.feeMinor > 0 ? `komissiya ${formatShort(item.feeMinor, item.currency)}` : null, item.cashbackMinor > 0 ? `keshbek ${formatShort(item.cashbackMinor, item.currency)}` : null) || null;

function debtText(item: HistoryItem): string {
  if (item.debtDirection === 'lent') return item.flow === 'out' ? 'Qarz berdim' : 'Qarzini qaytardi';
  return item.flow === 'in' ? 'Qarz oldim' : 'Qarzimni qaytardim';
}

export function HistoryRow({ item, category, onPress }: HistoryRowProps) {
  const common = { height: 58, valueWeight: '600' as const, onPress };
  if (item.kind === 'transfer') {
    const got = item.toCurrency && item.toCurrency !== item.currency ? `${formatShort(item.toAmountMinor ?? 0, item.toCurrency)} tushdi` : null;
    return (
      <Row {...common} title={`${item.walletName ?? ''} → ${item.toWalletName ?? ''}`} subtitle={joined('Oʻtkazma', got, extras(item))} value={amountOf(item)} valueColor={colors.secondary}
        icon={<Tile icon="swap" from="#B0B0B8" to="#7C7C84" />} />
    );
  }
  if (item.kind === 'debt') {
    const name = item.personName ?? '';
    return <Row {...common} title={name} subtitle={joined(debtText(item), lower(item.walletName), extras(item))} value={amountOf(item, item.flow === 'in')} valueColor={colors.label} icon={<Avatar name={name} />} />;
  }
  if (item.kind === 'loan') {
    const text = item.flow === 'in' ? 'Kredit olindi' : item.item || 'Kredit toʻlovi';
    return (
      <Row {...common} title={item.loanName ?? 'Kredit'} subtitle={joined(text, lower(item.walletName))} value={amountOf(item, item.flow === 'in')} valueColor={colors.label}
        icon={<Tile icon="percent" from="#8A80FA" to="#5B4FE0" />} />
    );
  }
  if (item.kind === 'income') {
    return (
      <Row {...common} title={item.item || 'Kirim'} subtitle={joined('Kirim', lower(item.walletName))} value={amountOf(item, true)} valueColor={colors.green}
        icon={<Tile icon="gift" from="#5AD07A" to="#1FA34A" />} />
    );
  }
  const name = category?.name ?? item.categoryName ?? 'Boshqa';
  return (
    <Row {...common} title={item.item || name} subtitle={joined(name, lower(item.walletName), extras(item))} value={amountOf(item)} valueColor={colors.label}
      icon={<Tile icon={category?.icon ?? 'dots'} from={category?.colorFrom ?? '#A9A9B0'} to={category?.colorTo ?? '#7C7C82'} />} />
  );
}
