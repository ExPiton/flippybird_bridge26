import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { encodeQR, qrPath } from '../src/qr.js';

// Not: Üretilen kodlar macOS'un CIDetector okuyucusuyla da çözülerek doğrulandı.
describe('QR kodu', () => {
  test('uzunluğa göre sürüm ve boyut', () => {
    assert.equal(encodeQR('A').version, 1);
    assert.equal(encodeQR('A').size, 21);
    const x = encodeQR('https://x.com/anaublockchain');
    assert.equal(x.version, 3);
    assert.equal(x.size, 29);
    assert.equal(encodeQR('https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv').version, 4);
  });

  test('bulucu desenleri köşelerde', () => {
    const { modules, size } = encodeQR('https://x.com/anaublockchain');
    for (const [x0, y0] of [[0, 0], [size - 7, 0], [0, size - 7]]) {
      for (let i = 0; i < 7; i++) {
        assert.equal(modules[y0][x0 + i], true);
        assert.equal(modules[y0 + 6][x0 + i], true);
      }
      assert.equal(modules[y0 + 1][x0 + 1], false);
      assert.equal(modules[y0 + 3][x0 + 3], true);
    }
    assert.equal(modules[size - 8][8], true); // koyu modül
  });

  test('aynı metin hep aynı kodu verir; çok uzun metin reddedilir', () => {
    assert.deepEqual(encodeQR('Uçan Blok').modules, encodeQR('Uçan Blok').modules);
    assert.throws(() => encodeQR('x'.repeat(400)));
  });

  test('SVG yolu sessiz alanla', () => {
    const { viewSize, d } = qrPath(encodeQR('A'));
    assert.equal(viewSize, 29);
    assert.match(d, /^M4 4h1v1h-1z/);
  });
});
