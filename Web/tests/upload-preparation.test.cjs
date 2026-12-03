const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dataModule = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
const policyUrl = dataModule(fs.readFileSync(path.join(__dirname, '../src/generated/media-policy.js'), 'utf8'));
const preparationUrl = dataModule(fs.readFileSync(path.join(__dirname, '../src/services/uploadPreparation.js'), 'utf8')
  .replaceAll("'@/generated/media-policy'", JSON.stringify(policyUrl)));
const modules = Promise.all([import(policyUrl), import(preparationUrl)]);
const MiB = 1024 * 1024;
const file = (name, type, size) => ({ name, type, size });

function imageAdapter(t, { bytes = 3, fail = false } = {}) {
  const calls = { closed: 0 };
  for (const [key, value] of Object.entries({
    createImageBitmap: async () => {
      if (fail) throw new Error('Corrupt image');
      return { width: 3200, height: 1600, close() { calls.closed++; } };
    },
    document: { createElement: tag => {
      assert.equal(tag, 'canvas');
      const canvas = {
        getContext: () => ({ fillRect() {}, drawImage() {} }),
        toBlob: (callback, type, quality) => {
          calls.width = canvas.width;
          calls.height = canvas.height;
          calls.type = type;
          calls.quality = quality;
          callback(new Blob([new Uint8Array(bytes)], { type }));
        },
      };
      return canvas;
    } },
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  return calls;
}

test('creation without attachments does not invoke an image adapter', async () => {
  const [, { prepareUploadFiles }] = await modules;
  assert.deepEqual(await prepareUploadFiles([]), []);
});

test('order condition evidence is optional, limited to one image and rejects documents', async t => {
  imageAdapter(t);
  const [{ UPLOAD_POLICY }, { prepareUploadFiles }] = await modules;
  const context = 'marketplace_order_evidence';
  assert.equal(UPLOAD_POLICY.contexts[context].requiredForReady, false);
  assert.deepEqual(await prepareUploadFiles([], { context }), []);
  const photo = file('photo.png', 'image/png', 100);
  assert.equal((await prepareUploadFiles([photo], { context })).length, 1);
  await assert.rejects(prepareUploadFiles([photo, photo], { context }), /1 archivos/);
  await assert.rejects(prepareUploadFiles([file('proof.pdf', 'application/pdf', 100)], { context }), /formato/);
});

test('quantity limits apply to general, payment and profile uploads', async () => {
  const [, { prepareUploadFiles }] = await modules;
  const pdf = file('proof.pdf', 'application/pdf', 1);
  assert.equal((await prepareUploadFiles(Array(6).fill(pdf))).length, 6);
  await assert.rejects(prepareUploadFiles(Array(7).fill(pdf)), /6 archivos/);
  for (const context of ['payment', 'user']) {
    assert.equal((await prepareUploadFiles([pdf], { context })).length, 1);
    await assert.rejects(prepareUploadFiles([pdf, pdf], { context }), /1 archivos/);
  }
});

test('unsupported, empty and oversized originals are rejected before decoding', async () => {
  const [, { prepareUploadFiles }] = await modules;
  for (const input of [file('script.svg', 'image/svg+xml', 5), file('empty.png', 'image/png', 0),
    file('large.png', 'image/png', 20 * MiB + 1), file('large.pdf', 'application/pdf', 10 * MiB + 1),
    file('large.mp4', 'video/mp4', 50 * MiB + 1)]) {
    await assert.rejects(prepareUploadFiles([input]));
  }
});

test('PDF and video uploads enforce the combined total size', async () => {
  const [, { prepareUploadFiles }] = await modules;
  const pdf = file('proof.pdf', 'application/pdf', 10 * MiB);
  const video = file('video.mp4', 'video/mp4', 50 * MiB);
  assert.deepEqual(await prepareUploadFiles([video, pdf]), [video, pdf]);
  await assert.rejects(prepareUploadFiles([video, pdf, pdf]), /60 MB/);
});

test('image preparation retains the configured dimensions, quality and JPEG payload', async t => {
  const calls = imageAdapter(t);
  const [{ UPLOAD_POLICY }, { prepareUploadFiles }] = await modules;
  const prepared = await prepareUploadFiles([file('photo.png', 'image/png', 20 * MiB)]);
  assert.equal(prepared[0].name, 'photo.jpg');
  assert.equal(prepared[0].type, 'image/jpeg');
  assert.equal(prepared[0].size, 3);
  assert.equal(calls.width, UPLOAD_POLICY.image.outputDimension);
  assert.equal(calls.height, UPLOAD_POLICY.image.outputDimension / 2);
  assert.equal(calls.quality, UPLOAD_POLICY.image.clientJpegQuality / 100);
  assert.equal(calls.closed, 1);
});

test('corrupt images reject the whole batch', async t => {
  imageAdapter(t, { fail: true });
  const [, { prepareUploadFiles }] = await modules;
  await assert.rejects(prepareUploadFiles([file('proof.pdf', 'application/pdf', 1),
    file('broken.png', 'image/png', 5)]), /No se pudo preparar broken.png/);
});

test('compressed images above the API limit are rejected and release their bitmap', async t => {
  const calls = imageAdapter(t, { bytes: 5 * MiB + 1 });
  const [, { prepareUploadFiles }] = await modules;
  await assert.rejects(prepareUploadFiles([file('photo.png', 'image/png', 10)]), /5 MB/);
  assert.equal(calls.closed, 1);
});
