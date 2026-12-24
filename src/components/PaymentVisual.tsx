interface PaymentVisualProps {
  code: string;
  storeName?: string;
}

function hashChar(str: string, idx: number): number {
  let h = 2166136261 ^ idx;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function QrisGraphic({ code, storeName = 'LensaKarya' }: PaymentVisualProps) {
  const size = 21;
  const cells: { x: number; y: number }[] = [];

  const isFinder = (x: number, y: number) =>
    (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (isFinder(x, y)) continue;
      if (hashChar(code, x * 31 + y * 17) % 10 < 5) {
        cells.push({ x, y });
      }
    }
  }

  const drawFinder = (ox: number, oy: number) => (
    <g key={`${ox}-${oy}`}>
      <rect x={ox} y={oy} width={7} height={7} fill="#18181B" />
      <rect x={ox + 1} y={oy + 1} width={5} height={5} fill="#FFFFFF" />
      <rect x={ox + 2} y={oy + 2} width={3} height={3} fill="#18181B" />
    </g>
  );

  return (
    <div className="inline-flex flex-col items-center bg-white border border-[#E6E6E1] rounded-xl p-4">
      <div className="w-full flex items-center justify-between gap-3 text-[11px] font-semibold tracking-wide text-[#18181B] pb-2 mb-2 border-b border-[#EFEFEB]">
        <span>QRIS</span>
        <span className="font-mono text-[#5C5C63] truncate max-w-[130px] uppercase">
          {storeName}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-44 h-44"
        role="img"
        aria-label={`Kode QRIS ${code}`}
      >
        <rect width={size} height={size} fill="#FFFFFF" />
        {drawFinder(0, 0)}
        {drawFinder(size - 7, 0)}
        {drawFinder(0, size - 7)}
        {cells.map((c) => (
          <rect key={`${c.x}-${c.y}`} x={c.x} y={c.y} width={1} height={1} fill="#18181B" />
        ))}
      </svg>
      <p className="mt-2 font-mono text-[11px] text-[#5C5C63] tabular-nums">{code}</p>
    </div>
  );
}
