// In each path the velocity changes gradually. Store differences of velocity
// in separate byte planes so gzip sees the repeated high bytes. Reversible
// integer arithmetic preserves the original points, including extreme outliers.
export function transformFlow(bytes, unpack = false) {
  const { length } = bytes;
  const count = (length - 16) / 88;
  if (!Number.isInteger(count) || count < 1) throw Error("Invalid flow length");
  const result = new Uint8Array(length);
  result.set(bytes.subarray(0, 16));
  const rows = unpack ? result : bytes;
  const planes = unpack ? bytes : result;
  const view = new DataView(rows.buffer, rows.byteOffset, length);
  if (view.getUint32(0, true) !== count) throw Error("Invalid flow header");
  for (let i = 0; i < count; i++) {
    const offset = 16 + i * 88;
    for (const axis of [0, 2]) {
      let x = 0, dx = 0;
      for (let j = 0; j < 21; j++) {
        // Both the four-step and sixteen-step paths leave the same point.
        if (j === 1 || j === 5) {
          x = view.getUint16(offset + axis, true);
          dx = 0;
        }
        const pos = offset + 4 * j + axis;
        const idx = 16 + (4 * j + axis) * count + i;
        if (unpack) {
          const change = planes[idx] | (planes[idx + count] << 8);
          view.setUint16(pos, x + dx + change, true);
        }
        const next = view.getUint16(pos, true);
        if (!unpack) {
          const change = next - x - dx;
          planes[idx] = change;
          planes[idx + count] = change >> 8;
        }
        dx = next - x;
        x = next;
      }
    }
    for (let j = 0; j < 4; j++) {
      const k = 16 + (84 + j) * count + i;
      if (unpack) rows[offset + 84 + j] = planes[k];
      else planes[k] = rows[offset + 84 + j];
    }
  }
  return result;
}
