import { useId, useMemo, useState, type CSSProperties } from 'react';
import { View } from 'react-native';
import type { GlassGroupProps, GlassProps } from './glass.types';

interface Size {
  width: number;
  height: number;
}

/** Orqadagi rasmni SVG filtr bilan sindirish faqat Chromium'da ishlaydi. Safari'da xiralik va yorug' qirra qoladi. */
const canRefract = typeof window !== 'undefined' && 'chrome' in window;
const BEZEL = 18;

/** Shisha chetidagi egilishni rangga yozadi: qizil gorizontal, yashil vertikal siljish. */
function lensMap({ width, height }: Size, corner: number): string | null {
  if (!width || !height) return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const image = context.createImageData(width, height);
  const radius = Math.min(corner, width / 2, height / 2);
  const bezel = Math.min(BEZEL, height / 2);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const px = x + 0.5 - width / 2;
      const py = y + 0.5 - height / 2;
      const qx = Math.abs(px) - (width / 2 - radius);
      const qy = Math.abs(py) - (height / 2 - radius);
      const inCorner = qx > 0 && qy > 0;
      const length = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
      const inside = radius - (inCorner ? length : Math.max(qx, qy));
      const strength = inside >= bezel ? 0 : Math.pow(1 - Math.max(0, inside) / bezel, 2.2);
      const nx = inCorner ? (qx / length) * Math.sign(px) : qx > qy ? Math.sign(px) : 0;
      const ny = inCorner ? (qy / length) * Math.sign(py) : qx > qy ? 0 : Math.sign(py);
      const at = (y * width + x) * 4;
      image.data[at] = 128 - nx * strength * 127;
      image.data[at + 1] = 128 - ny * strength * 127;
      image.data[at + 2] = 128;
      image.data[at + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

const layer: CSSProperties = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'none' };

/** Brauzerdagi sinov uchun taqlid. Haqiqiy Liquid Glass faqat iPhone'da, glass.tsx da. */
export function Glass({ children, corner, tint, style }: GlassProps) {
  const id = `lens${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [size, setSize] = useState<Size | null>(null);
  const map = useMemo(() => (canRefract && size && !tint ? lensMap(size, corner) : null), [size, corner, tint]);
  const backdrop = map ? `url(#${id}) saturate(170%)` : 'blur(9px) saturate(190%)';
  return (
    <View
      style={[{ borderRadius: corner }, style]}
      onLayout={({ nativeEvent: { layout } }) => {
        const next = { width: Math.round(layout.width), height: Math.round(layout.height) };
        setSize((current) => (current?.width === next.width && current.height === next.height ? current : next));
      }}
    >
      {map && size ? (
        <svg aria-hidden width={0} height={0} style={{ position: 'absolute' }}>
          <filter id={id} x={0} y={0} width={size.width} height={size.height} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feImage href={map} x={0} y={0} width={size.width} height={size.height} result="map" preserveAspectRatio="none" />
            <feGaussianBlur in="SourceGraphic" stdDeviation={5} result="soft" />
            <feDisplacementMap in="soft" in2="map" scale={46} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
      ) : null}
      <div
        style={{
          ...layer,
          borderRadius: corner,
          background: tint
            ? `linear-gradient(180deg, rgba(255,255,255,0.26), rgba(255,255,255,0) 55%), ${tint}`
            : 'linear-gradient(180deg, rgba(255,255,255,0.46), rgba(255,255,255,0.26))',
          backdropFilter: tint ? undefined : backdrop,
          WebkitBackdropFilter: tint ? undefined : backdrop,
          boxShadow: tint
            ? '0 8px 24px rgba(10,108,245,0.34), inset 0 -6px 12px rgba(255,255,255,0.14)'
            : '0 10px 30px rgba(16,32,58,0.16), 0 1px 3px rgba(16,32,58,0.10), inset 0 0 14px rgba(255,255,255,0.55)',
        }}
      />
      <div
        style={{
          ...layer,
          borderRadius: corner,
          padding: 1.3,
          background: 'linear-gradient(135deg, rgba(255,255,255,0.98), rgba(255,255,255,0.25) 34%, rgba(255,255,255,0.18) 62%, rgba(255,255,255,0.9))',
          mask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
          maskComposite: 'exclude',
          WebkitMaskComposite: 'xor',
        }}
      />
      <View style={{ flex: 1, borderRadius: corner }}>{children}</View>
    </View>
  );
}

export function GlassGroup({ children, style }: GlassGroupProps) {
  return <View style={style}>{children}</View>;
}
