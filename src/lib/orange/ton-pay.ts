// GRAM (TON) payments through TON Connect. Browser-only; import lazily from handlers.

// CRC32C (Castagnoli), used by the BOC format.
function crc32c(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const b of bytes) {
    crc ^= b;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0x82f63b78 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Base64 BOC of a single cell holding a text comment (op 0 + UTF-8), as wallets expect. */
export function commentPayload(text: string): string {
  const data = new Uint8Array([0, 0, 0, 0, ...new TextEncoder().encode(text)]);
  if (data.length > 127) throw new Error("comment too long");
  const cell = new Uint8Array([0x00, data.length * 2, ...data]); // d1 (no refs), d2 (full bytes)
  const header = new Uint8Array([
    0xb5, 0xee, 0x9c, 0x72, // magic
    0x41, // has_crc32c, ref size = 1 byte
    0x01, // offset size = 1 byte
    0x01, // cells
    0x01, // roots
    0x00, // absent
    cell.length, // total cells size
    0x00, // root index
  ]);
  const body = new Uint8Array([...header, ...cell]);
  const crc = crc32c(body);
  const out = new Uint8Array([...body, crc & 0xff, (crc >>> 8) & 0xff, (crc >>> 16) & 0xff, (crc >>> 24) & 0xff]);
  let bin = "";
  for (const b of out) bin += String.fromCharCode(b);
  return btoa(bin);
}

type TonUI = {
  connected: boolean;
  openModal: () => Promise<void>;
  onStatusChange: (cb: (w: unknown) => void) => () => void;
  sendTransaction: (tx: { validUntil: number; messages: { address: string; amount: string; payload?: string }[] }) => Promise<unknown>;
};

let ui: TonUI | null = null;

async function getUI(): Promise<TonUI> {
  if (ui) return ui;
  const { TonConnectUI } = await import("@tonconnect/ui");
  ui = new TonConnectUI({ manifestUrl: `${window.location.origin}/tonconnect-manifest.json` }) as unknown as TonUI;
  return ui;
}

async function ensureConnected(t: TonUI) {
  if (t.connected) return;
  await new Promise<void>((resolve, reject) => {
    const off = t.onStatusChange((w) => {
      if (w) {
        off();
        resolve();
      }
    });
    t.openModal().catch((e) => {
      off();
      reject(e);
    });
    setTimeout(() => {
      off();
      if (!t.connected) reject(new Error("wallet_not_connected"));
    }, 180_000);
  });
}

export async function payWithWallet(opts: { address: string; amountNano: string; memo: string }) {
  const t = await getUI();
  await ensureConnected(t);
  await t.sendTransaction({
    validUntil: Math.floor(Date.now() / 1000) + 600,
    messages: [{ address: opts.address, amount: opts.amountNano, payload: commentPayload(opts.memo) }],
  });
}

export const tonkeeperLink = (o: { address: string; amountNano: string; memo: string }) =>
  `https://app.tonkeeper.com/transfer/${o.address}?amount=${o.amountNano}&text=${encodeURIComponent(o.memo)}`;
