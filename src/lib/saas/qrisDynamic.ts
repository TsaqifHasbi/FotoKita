interface EmvTlvTag {
  tag: string;
  value: string;
}

function parseEmvTlv(raw: string): EmvTlvTag[] | null {
  const clean = raw.trim();
  if (!clean.startsWith("0002")) return null;
  const tags: EmvTlvTag[] = [];
  let idx = 0;

  while (idx < clean.length) {
    if (idx + 4 > clean.length) return null;
    const tag = clean.slice(idx, idx + 2);
    const lenStr = clean.slice(idx + 2, idx + 4);
    if (!/^\d{2}$/.test(lenStr)) return null;
    const len = parseInt(lenStr, 10);
    const valStart = idx + 4;
    const valEnd = valStart + len;
    if (valEnd > clean.length) return null;
    const value = clean.slice(valStart, valEnd);
    tags.push({ tag, value });
    idx = valEnd;
    if (tag === "63") break;
  }

  return tags.length >= 3 ? tags : null;
}

function serializeEmvTlv(tags: EmvTlvTag[]): string {
  return tags
    .map((t) => `${t.tag}${String(t.value.length).padStart(2, "0")}${t.value}`)
    .join("");
}

/** EMVCo QRIS CRC-16/CCITT-FALSE checksum (polynomial 0x1021, initial 0xFFFF). */
export function computeEmvCrc16(payloadWith6304: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payloadWith6304.length; i++) {
    crc ^= payloadWith6304.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function isValidQrisPayload(raw: string): boolean {
  const tags = parseEmvTlv(raw);
  if (!tags) return false;
  const crcTag = tags.find((t) => t.tag === "63");
  if (!crcTag || crcTag.value.length !== 4) return false;
  const withoutCrc = serializeEmvTlv(tags.filter((t) => t.tag !== "63"));
  const expected = computeEmvCrc16(`${withoutCrc}6304`);
  return crcTag.value.toUpperCase() === expected;
}

/**
 * Converts a static Indonesian EMVCo QRIS string into a dynamic QRIS string
 * containing the exact IDR nominal in Tag 54 and recalculated Tag 63 CRC-16 checksum.
 */
export function buildDynamicQrisPayload(staticPayload: string, amountIdr: number): string | null {
  const cleanAmount = Math.round(amountIdr);
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) return null;

  const parsed = parseEmvTlv(staticPayload);
  if (!parsed) return null;

  const bodyTags = parsed.filter((t) => t.tag !== "63");
  const nextTags: EmvTlvTag[] = [];
  let wroteAmount = false;
  const amountStr = String(cleanAmount);

  for (const t of bodyTags) {
    if (t.tag === "01") {
      // Tag 01 = "12" denotes dynamic QRIS with locked transaction amount
      nextTags.push({ tag: "01", value: "12" });
      continue;
    }
    if (t.tag === "54") {
      if (!wroteAmount) {
        nextTags.push({ tag: "54", value: amountStr });
        wroteAmount = true;
      }
      continue;
    }
    if (t.tag === "58" && !wroteAmount) {
      nextTags.push({ tag: "54", value: amountStr });
      wroteAmount = true;
    }
    nextTags.push(t);
  }

  if (!wroteAmount) {
    nextTags.push({ tag: "54", value: amountStr });
  }

  const base = `${serializeEmvTlv(nextTags)}6304`;
  return `${base}${computeEmvCrc16(base)}`;
}
