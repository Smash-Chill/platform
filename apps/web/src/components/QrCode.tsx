import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

interface Props {
  readonly value: string;
  /** Accessible description; the URL itself is rarely useful read aloud. */
  readonly label: string;
  /** Quiet zone in modules. Four is the spec's minimum for reliable scanning. */
  readonly margin?: number;
}

/**
 * A QR code as inline SVG (P5.6).
 *
 * Drawn from the encoder's module grid into real SVG elements rather than through the
 * library's own `createSvgTag`, which returns a string and would need
 * `dangerouslySetInnerHTML`. Inline SVG also scales to whatever the print or screen size
 * is without a second raster asset.
 *
 * Error correction level M, the usual compromise: it survives a creased sheet taped to a
 * wall without making the code dense enough to need a close scan.
 *
 * One path of rectangles rather than one element per module: a court URL is about a
 * thousand modules, and a single path keeps the printed sheet light enough to render
 * quickly on a phone.
 */
export function QrCode({ value, label, margin = 4 }: Props) {
  const { path, size } = useMemo(() => {
    // 0 picks the smallest version that fits the data.
    const code = qrcode(0, 'M');
    code.addData(value);
    code.make();

    const count = code.getModuleCount();
    const parts: string[] = [];
    for (let row = 0; row < count; row += 1) {
      for (let column = 0; column < count; column += 1) {
        if (code.isDark(row, column)) {
          parts.push(`M${String(column + margin)} ${String(row + margin)}h1v1h-1z`);
        }
      }
    }
    return { path: parts.join(''), size: count + margin * 2 };
  }, [value, margin]);

  return (
    <svg
      viewBox={`0 0 ${String(size)} ${String(size)}`}
      role="img"
      aria-label={label}
      className="h-auto w-full"
      shapeRendering="crispEdges"
    >
      {/* White behind the code, so it scans on a dark page and prints correctly. */}
      <rect width={size} height={size} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}
