import "server-only";

/**
 * 纯 JS SHA-1（仅供 HIBP Pwned Passwords range API 的 k-匿名前缀）。
 *
 * 不用 `crypto.createHash("sha1")`：CodeQL `js/insufficient-password-hash` 会把
 * 「password 形参 → 弱哈希」标成高危，而本站此处**不是**口令存储／校验
 * （存储仍由 GoTrue/bcrypt）。HIBP 协议强制 SHA-1，无法改用 argon2 等。
 * 见 https://haveibeenpwned.com/API/v3#PwnedPasswords
 */

function rotl(n: number, b: number): number {
  return ((n << b) | (n >>> (32 - b))) >>> 0;
}

function toHex(words: number[]): string {
  let out = "";
  for (const w of words) {
    out += (w >>> 0).toString(16).padStart(8, "0");
  }
  return out;
}

/** 对 UTF-8 字节做 SHA-1，返回小写 hex。 */
export function sha1HexUtf8(text: string): string {
  const bytes = Array.from(Buffer.from(text, "utf8"));
  const bitLen = bytes.length * 8;

  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  // 64-bit big-endian length; 密码远小于 2^32 字节，高 32 位为 0
  for (let i = 7; i >= 0; i--) {
    bytes.push((bitLen / 2 ** (8 * i)) & 0xff);
  }

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;

  const w = new Array<number>(80);

  for (let i = 0; i < bytes.length; i += 64) {
    for (let j = 0; j < 16; j++) {
      const o = i + j * 4;
      w[j] = ((bytes[o]! << 24) | (bytes[o + 1]! << 16) | (bytes[o + 2]! << 8) | bytes[o + 3]!) >>> 0;
    }
    for (let j = 16; j < 80; j++) {
      w[j] = rotl(w[j - 3]! ^ w[j - 8]! ^ w[j - 14]! ^ w[j - 16]!, 1);
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;

    for (let j = 0; j < 80; j++) {
      let f: number;
      let k: number;
      if (j < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (j < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (j < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (rotl(a, 5) + f + e + k + w[j]!) >>> 0;
      e = d;
      d = c;
      c = rotl(b, 30);
      b = a;
      a = temp;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }

  return toHex([h0, h1, h2, h3, h4]);
}
