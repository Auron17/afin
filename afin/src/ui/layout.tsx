import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useKeyboardOpen } from '@/hooks/use-keyboard-open';
import { GlassButton } from './controls';
import { colors } from './theme';
import { Txt } from './txt';

export const TAB_SPACE = 118;

interface HeaderProps {
  title?: string;
  left?: ReactNode;
  right?: ReactNode;
}

export function Header({ title, left, right }: HeaderProps) {
  return (
    <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', gap: 10, minWidth: 44 }}>{left}</View>
      {title ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 60, right: 60 }}>
          <Txt weight="600" align="center" lines={1} heading>{title}</Txt>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>{right}</View>
    </View>
  );
}

function SkyBackground() {
  const { width } = useWindowDimensions();
  return (
    <Svg width={width} height={330} style={{ position: 'absolute', top: 0, left: 0 }} aria-hidden>
      <Defs>
        <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#C6E1FF" />
          <Stop offset="0.515" stopColor="#E3EFFB" />
          <Stop offset="1" stopColor={colors.background} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={330} fill="url(#sky)" />
    </Svg>
  );
}

interface ScreenProps {
  children: ReactNode;
  sky?: boolean;
  /** Pastda suzib turgan bo'limlar paneli uchun joy */
  tabs?: boolean;
  scroll?: boolean;
  footer?: ReactNode;
}

export function Screen({ children, sky, tabs, scroll = true, footer }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const top = Math.max(insets.top, 12) + 4;
  const bottom = tabs ? TAB_SPACE : Math.max(insets.bottom, 16) + 12;
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {sky ? <SkyBackground /> : null}
      {scroll ? (
        <ScrollView
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: top, paddingHorizontal: 20, paddingBottom: footer ? 16 : bottom }}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, paddingTop: top, paddingHorizontal: 20 }}>{children}</View>
      )}
      {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: bottom, gap: 10 }}>{footer}</View> : null}
    </View>
  );
}

interface FormScreenProps {
  title: string;
  onClose: () => void;
  right?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

/** Ma'lumot kiritiladigan alohida sahifa. Telefon klaviaturasi ochilsa, pastdagi raqamlar yashirinadi: ikkalasi birga ekranni yopib qo'yadi. */
export function FormScreen({ title, onClose, right, children, footer }: FormScreenProps) {
  const insets = useSafeAreaInsets();
  const typing = useKeyboardOpen();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.background, paddingTop: Math.max(insets.top, 12) + 4 }}>
      <View style={{ paddingHorizontal: 20 }}>
        <Header title={title} left={<GlassButton icon="back" label="Orqaga" onPress={onClose} />} right={right} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: 16 }}>
        {children}
      </ScrollView>
      {footer && !typing ? <View style={{ paddingTop: 6, paddingBottom: Math.max(insets.bottom, 22), gap: 8 }}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}
