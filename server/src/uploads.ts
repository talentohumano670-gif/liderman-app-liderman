/**
 * Upload validation (OWASP M4 / A05): every picture stored in the system must be a real JPEG, PNG,
 * WebP or GIF image, checked by its magic bytes — not by what the client claims. SVG and any other
 * type (scripts, executables, documents disguised as images) are rejected.
 */
const MAX_BYTES = 1_500_000; // ~1.5 MB per image (phone photos are compressed to <300 KB by the app)

const SIGNATURES: [string, (b: Buffer) => boolean][] = [
  ['jpeg', b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['png', b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
  ['gif', b => b.subarray(0, 4).toString('ascii') === 'GIF8'],
  ['webp', b => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP'],
];

/** Returns null when `v` is a valid image data URL, otherwise the reason. */
export function imageProblem(v: unknown): string | null {
  if (typeof v !== 'string') return 'no es una imagen';
  const m = v.match(/^data:image\/(jpeg|jpg|png|gif|webp);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!m) return 'formato no permitido (solo JPG, PNG, WebP o GIF)';
  const bytes = Buffer.from(m[2], 'base64');
  if (bytes.length > MAX_BYTES) return 'imagen demasiado grande';
  if (!SIGNATURES.some(([, ok]) => ok(bytes))) return 'el contenido no corresponde a una imagen';
  return null;
}

/** Image fields allowed in SOC collections: key name → whether it holds a data URL picture. */
const IMAGE_KEYS = new Set(['foto', 'logo', 'fotoSalida', 'imagen']);

/**
 * Walk a SOC collection and return the first invalid embedded file, if any.
 * Any string starting with "data:" anywhere must be a valid image in an image field.
 */
export function findInvalidUpload(value: unknown, path = ''): string | null {
  if (typeof value === 'string') {
    if (!/^data:[a-z]+\/[a-z0-9.+-]+[;,]/i.test(value)) return null; // embedded file (data URL), not plain text
    const field = path.split('.').pop() || '';
    if (!IMAGE_KEYS.has(field) && !/^fotos\[\d+\]$/.test(field)) return `${path}: archivo no permitido en este campo`;
    const p = imageProblem(value);
    return p ? `${path}: ${p}` : null;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const p = findInvalidUpload(value[i], `${path}[${i}]`.replace(/^\./, ''));
      if (p) return p;
    }
    return null;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      const p = findInvalidUpload(v, path ? `${path}.${k}` : k);
      if (p) return p;
    }
  }
  return null;
}
