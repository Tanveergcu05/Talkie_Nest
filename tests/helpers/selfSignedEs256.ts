import { createSign, generateKeyPairSync, X509Certificate, type KeyObject } from 'node:crypto';

function encodeLength(len: number): Buffer {
  if (len < 128) return Buffer.from([len]);
  if (len < 256) return Buffer.from([0x81, len]);
  return Buffer.from([0x82, (len >> 8) & 0xff, len & 0xff]);
}

function tlv(tag: number, value: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), encodeLength(value.length), value]);
}

function seq(...parts: Buffer[]): Buffer {
  return tlv(0x30, Buffer.concat(parts));
}

function encodeOid(oid: string): Buffer {
  const parts = oid.split('.').map((x) => Number.parseInt(x, 10));
  const out: number[] = [40 * parts[0] + parts[1]];
  for (let i = 2; i < parts.length; i++) {
    let v = parts[i];
    if (v < 128) {
      out.push(v);
      continue;
    }
    const stack: number[] = [];
    stack.push(v & 0x7f);
    v >>= 7;
    while (v > 0) {
      stack.push((v & 0x7f) | 0x80);
      v >>= 7;
    }
    while (stack.length) out.push(stack.pop() as number);
  }
  return tlv(0x06, Buffer.from(out));
}

function utcTime(d: Date): Buffer {
  const yy = String(d.getUTCFullYear()).slice(2);
  const pad = (n: number) => String(n).padStart(2, '0');
  const s = `${yy}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
  return tlv(0x17, Buffer.from(s, 'ascii'));
}

function nameCn(cn: string): Buffer {
  const attr = seq(encodeOid('2.5.4.3'), tlv(0x0c, Buffer.from(cn, 'utf8')));
  return seq(tlv(0x31, attr));
}

/** Minimal self-signed P-256 cert + PKCS8 key for Apple JWS unit tests. */
export function makeSelfSignedEs256Cert(cn = 'TalkieNest Test Apple JWS'): {
  privateKey: KeyObject;
  privateKeyPem: string;
  certPem: string;
  x5c: string;
} {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const spki = publicKey.export({ type: 'spki', format: 'der' }) as Buffer;
  const issuer = nameCn(cn);
  const now = new Date();
  const later = new Date(now.getTime() + 10 * 365 * 24 * 60 * 60 * 1000);
  const signatureAlg = seq(encodeOid('1.2.840.10045.4.3.2'));
  const tbs = seq(
    tlv(0xa0, tlv(0x02, Buffer.from([0x02]))),
    tlv(0x02, Buffer.from([0x01])),
    signatureAlg,
    issuer,
    seq(utcTime(now), utcTime(later)),
    issuer,
    spki,
  );
  const signature = createSign('SHA256').update(tbs).sign(privateKey);
  const certDer = seq(
    tbs,
    signatureAlg,
    tlv(0x03, Buffer.concat([Buffer.from([0x00]), signature])),
  );
  const certPem = `-----BEGIN CERTIFICATE-----\n${certDer.toString('base64').match(/.{1,64}/g)!.join('\n')}\n-----END CERTIFICATE-----\n`;
  // Sanity: Node must parse it
  void new X509Certificate(certPem);
  return {
    privateKey,
    privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string,
    certPem,
    x5c: certDer.toString('base64'),
  };
}
