import { readFileSync, writeFileSync } from "node:fs";

export interface Sound { rate: number; samples: Int16Array }

/** Reads a 16-bit, one-channel WAV. */
export function readWav(file: string): Sound {
  const b = readFileSync(file);
  let rate = 0;
  for (let at = 12; at + 8 <= b.length;) {
    const [name, size] = [b.toString("latin1", at, at + 4), b.readUInt32LE(at + 4)];
    if (name === "fmt ") {
      if (b.readUInt16LE(at + 10) !== 1 || b.readUInt16LE(at + 22) !== 16) throw new Error(`${file} isn't a 16-bit, one-channel WAV`);
      rate = b.readUInt32LE(at + 12);
    }
    if (name === "data") return { rate, samples: new Int16Array(Uint8Array.from(b.subarray(at + 8, at + 8 + size - (size % 2))).buffer) };
    at += 8 + size + (size % 2);
  }
  throw new Error(`${file} isn't a WAV`);
}

export function writeWav(file: string, { rate, samples }: Sound): void {
  const head = Buffer.alloc(44);
  head.write("RIFF", 0); head.writeUInt32LE(36 + samples.byteLength, 4); head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(samples.byteLength, 40);
  writeFileSync(file, Buffer.concat([head, Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength)]));
}

/** Cuts the quiet from both ends, keeping a little so no word is clipped. `cut` is the seconds taken off the start. */
export function trim({ rate, samples }: Sound, quiet = 330, keep = 0.06): Sound & { cut: number } {
  const loud = (s: number) => Math.abs(s) > quiet;
  const first = samples.findIndex(loud);
  if (first < 0) return { rate, samples: new Int16Array(), cut: 0 };
  const pad = Math.round(keep * rate);
  const from = Math.max(0, first - pad);
  return { rate, cut: from / rate, samples: samples.slice(from, samples.findLastIndex(loud) + 1 + pad) };
}
