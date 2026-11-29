/** Decorative row of pearls (graduated dots). */
export function Pearls({ className = "" }: { className?: string }) {
  const sizes = [6, 8, 10, 8, 6];
  return (
    <div className={`flex items-center justify-center gap-[7px] ${className}`} aria-hidden="true">
      {sizes.map((s, i) => (
        <span
          key={i}
          className={`rounded-full ${i === 2 ? "bg-gold" : i % 2 ? "bg-[#cbbd98]" : "bg-[#e4dccb]"}`}
          style={{ width: s, height: s }}
        />
      ))}
    </div>
  );
}
