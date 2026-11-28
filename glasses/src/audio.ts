// The SDK delivers PCM 16 kHz, signed 16-bit little-endian, mono. Wrap it as WAV for Whisper.
export function pcmToWavBase64(chunks: Uint8Array[]): string {
  const len = chunks.reduce((n, c) => n + c.length, 0)
  const buf = new ArrayBuffer(44 + len)
  const v = new DataView(buf)
  const str = (o: number, s: string) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)))
  str(0, 'RIFF'); v.setUint32(4, 36 + len, true); str(8, 'WAVE')
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, len, true)
  const out = new Uint8Array(buf)
  let o = 44
  for (const c of chunks) { out.set(c, o); o += c.length }
  let bin = ''
  for (let i = 0; i < out.length; i += 0x8000) bin += String.fromCharCode(...out.subarray(i, i + 0x8000))
  return btoa(bin)
}
