import { useState } from 'react';
import { View } from 'react-native';
import { Button } from './controls';
import { colors } from './theme';
import { Txt } from './txt';

interface ConfirmDeleteProps {
  title: string;
  question: string;
  pending: boolean;
  onConfirm: () => void;
  action?: string;
}

export function ConfirmDelete({ title, question, pending, onConfirm, action = 'Oʻchirish' }: ConfirmDeleteProps) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <Button title={title} variant="danger" onPress={() => setAsking(true)} />;
  return (
    <View style={{ gap: 10 }}>
      <Txt size={15} color={colors.secondary} align="center">{question}</Txt>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Button title="Qoldirish" variant="plain" onPress={() => setAsking(false)} /></View>
        <View style={{ flex: 1 }}><Button title={action} variant="danger" pending={pending} onPress={onConfirm} /></View>
      </View>
    </View>
  );
}
