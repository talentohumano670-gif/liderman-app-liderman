/**
 * Web NFC (NDEFReader): Chrome on Android only, over HTTPS, with the screen on and the app in front.
 * Not available on iOS or inside the Android WebView of the APK. Tags hold the same PUNTO|… payload as the QR.
 */
interface NdefRecord { recordType: string; data?: DataView; encoding?: string }
interface NdefReadingEvent extends Event { message: { records: NdefRecord[] }; serialNumber?: string }
interface NdefReaderLike extends EventTarget {
  scan(opts?: { signal?: AbortSignal }): Promise<void>;
  write(msg: { records: { recordType: string; data: string }[] }, opts?: { signal?: AbortSignal; overwrite?: boolean }): Promise<void>;
}
type NdefCtor = new () => NdefReaderLike;

const Reader = (): NdefCtor | null => (typeof window !== 'undefined' && 'NDEFReader' in window ? (window as unknown as { NDEFReader: NdefCtor }).NDEFReader : null);

export const nfcSupported = () => !!Reader();

const decode = (r: NdefRecord) => {
  if (!r.data) return '';
  const text = new TextDecoder(r.encoding || 'utf-8').decode(r.data);
  // URL records may wrap the payload, e.g. https://…/app.html#PUNTO|…
  const i = text.indexOf('PUNTO|');
  return i >= 0 ? text.slice(i) : text;
};

/** Wait for one tag; resolves with its text/URL payload. Abort with the returned `cancel`. */
export function readNfcOnce(): { result: Promise<string>; cancel: () => void } {
  const Ctor = Reader();
  const ctrl = new AbortController();
  const result = new Promise<string>((resolve, reject) => {
    if (!Ctor) return reject(new Error('NFC no disponible en este dispositivo'));
    const reader = new Ctor();
    reader.addEventListener('reading', ev => {
      const recs = (ev as NdefReadingEvent).message.records.filter(r => r.recordType === 'text' || r.recordType === 'url');
      const payload = recs.map(decode).find(Boolean);
      if (payload) { ctrl.abort(); resolve(payload); }
    });
    reader.addEventListener('readingerror', () => reject(new Error('No se pudo leer la etiqueta. Acérquela de nuevo.')));
    reader.scan({ signal: ctrl.signal }).catch(e => reject(new Error((e as Error).name === 'NotAllowedError' ? 'Permiso de NFC denegado.' : 'Active el NFC del celular.')));
  });
  return { result, cancel: () => ctrl.abort() };
}

/** Write a punto payload to a tag (setup by Líder Zonal / Supervisor). */
export async function writeNfc(payload: string, signal?: AbortSignal) {
  const Ctor = Reader();
  if (!Ctor) throw new Error('NFC no disponible en este dispositivo');
  await new Ctor().write({ records: [{ recordType: 'text', data: payload }] }, { signal, overwrite: true });
}
