export function Wordmark({ size = 22 }: { size?: number }) {
  return (
    <span className="font-display font-extrabold uppercase leading-none tracking-[-0.02em] text-ink" style={{ fontSize: size }}>
      CareBridge<sup className="ml-0.5 text-olive" style={{ fontSize: Math.max(7, size * 0.45) }}>®</sup>
    </span>
  );
}
