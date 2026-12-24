// A photo and a name in the parts library, and how parts end up on a card.

export type PartKind = 'blade' | 'ratchet' | 'bit';

/** What a blade was combined with the last time it was on a card. */
export interface Combo {
  ratchetId: string | null;
  bitId: string | null;
  bottomLabel: string;
  weightLabel: string;
}

export interface Part {
  id: string;
  kind: PartKind;
  name: string;
  imageDataUrl: string | null;
  imageZoom: number;
  imageOffsetX: number;
  imageOffsetY: number;
  combo?: Combo; // blades only
}

export const PART_KINDS: { kind: PartKind; one: string; many: string; example: string }[] = [
  { kind: 'blade', one: 'Blade', many: 'Blades', example: 'Spiral Capricorn' },
  { kind: 'ratchet', one: 'Ratchet', many: 'Ratchets', example: '1-60' },
  { kind: 'bit', one: 'Bit', many: 'Bits', example: 'Metal Taper' },
];

/** "metal_taper (2).png" becomes "Metal Taper"; names that cameras give are left out. */
export function nameFromFile(file: string): string {
  const base = file
    .replace(/\.[^.]+$/, '')
    .replace(/\s*\(\d+\)$/, '')
    .replace(/_+/g, ' ')
    .replace(/([a-z])-(?=[a-z])/gi, '$1 ')
    .trim();
  if (/^(img|dsc|pxl|image|photo|screenshot|whatsapp|unnamed|download)\b/i.test(base)) return '';
  if (/^[\d\s.-]{8,}$/.test(base) || /^[0-9a-f-]{16,}$/i.test(base)) return '';
  return base.replace(/(^|\s)[a-z]/g, (c) => c.toUpperCase());
}

/** The two halves of the lower label, "1-60 | METAL TAPER". */
export function splitLabel(label: string): { ratchet: string; bit: string } {
  const [ratchet, ...bit] = label.split('|');
  return { ratchet: ratchet.trim(), bit: bit.join('|').trim() };
}

/** The lower label with one half replaced. */
export function withPart(label: string, kind: 'ratchet' | 'bit', name: string): string {
  const halves = { ...splitLabel(label), [kind]: name.trim() };
  // A bit without a ratchet keeps its bar, so that it stays in its own half.
  return halves.bit ? `${halves.ratchet} | ${halves.bit}`.trim() : halves.ratchet;
}

const BACKUP = 'beyblade-parts';

export const toBackup = (parts: Part[]) => JSON.stringify({ format: BACKUP, version: 1, parts });

/** The parts in a backup file. Throws if it is something else. */
export function fromBackup(text: string): Part[] {
  let data: { format?: string; parts?: unknown };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file is not a parts backup.');
  }
  if (data?.format !== BACKUP || !Array.isArray(data.parts)) throw new Error('This file is not a parts backup.');
  const number = (value: unknown, otherwise: number) => (Number.isFinite(value) ? (value as number) : otherwise);
  return (data.parts as Partial<Part>[])
    .filter((p) => p && typeof p.id === 'string' && PART_KINDS.some((k) => k.kind === p.kind))
    .map((p) => ({
      id: p.id!,
      kind: p.kind!,
      name: String(p.name ?? ''),
      imageDataUrl: typeof p.imageDataUrl === 'string' && p.imageDataUrl.startsWith('data:image/') ? p.imageDataUrl : null,
      imageZoom: number(p.imageZoom, 1),
      imageOffsetX: number(p.imageOffsetX, 0),
      imageOffsetY: number(p.imageOffsetY, 0),
      ...(p.combo ? { combo: p.combo } : {}),
    }));
}
