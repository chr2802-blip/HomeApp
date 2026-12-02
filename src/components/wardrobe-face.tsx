/** A piece of clothing's picture; until pictures are stored, its glyph on its own tint. */
export function WardrobeFace({ emoji, tint, className = "" }: { emoji: string; tint: string; className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`flex items-center justify-center rounded-xl text-3xl ${className}`}
      style={{ backgroundColor: tint }}
    >
      {emoji}
    </div>
  );
}
