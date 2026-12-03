import { UPLOAD_POLICY, maxUploadFiles } from '@/generated/media-policy';
export { MAX_UPLOAD_FILES } from '@/generated/media-policy';

export async function prepareUploadFiles(files = [], { context } = {}) {
  const list = Array.from(files);
  const allowedFiles = maxUploadFiles(context);
  if (list.length > allowedFiles) throw new Error(`Puedes adjuntar hasta ${allowedFiles} archivos.`);
  const prepared = [];
  let total = 0;
  for (const file of list) {
    const isImage = UPLOAD_POLICY.image.mimeTypes.includes(file.type);
    const kind = isImage ? 'image' : UPLOAD_POLICY.document.mimeTypes.includes(file.type) ? 'file' : 'video';
    const allowedTypes = UPLOAD_POLICY.contexts[context]?.mediaTypes;
    if (allowedTypes && !allowedTypes.includes(kind)) throw new Error('El formato no está permitido en esta sección.');
    const max = isImage ? UPLOAD_POLICY.image.maxOriginalBytes
      : UPLOAD_POLICY.document.mimeTypes.includes(file.type) ? UPLOAD_POLICY.document.maxUploadBytes
        : UPLOAD_POLICY.video.mimeTypes.includes(file.type) ? UPLOAD_POLICY.video.maxUploadBytes : 0;
    if (!max) throw new Error('Formato no admitido. Usa JPG, PNG, WebP o PDF.');
    if (!file.size || file.size > max) {
      throw new Error(`${file.name} supera el límite de ${max / (1024 * 1024)} MB o está vacío.`);
    }
    let output = file;
    if (isImage) {
      let bitmap;
      try {
        bitmap = await createImageBitmap(file);
        const scale = Math.min(1, UPLOAD_POLICY.image.outputDimension / bitmap.width, UPLOAD_POLICY.image.outputDimension / bitmap.height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', UPLOAD_POLICY.image.clientJpegQuality / 100));
        if (!blob) throw new Error('Invalid image');
        output = new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' });
      } catch {
        throw new Error(`No se pudo preparar ${file.name}. Selecciona otra imagen.`);
      } finally {
        bitmap?.close();
      }
      if (!output.size || output.size > UPLOAD_POLICY.image.maxUploadBytes) {
        throw new Error(`No se pudo preparar ${file.name} dentro del límite de ${UPLOAD_POLICY.image.maxUploadBytes / (1024 * 1024)} MB. Selecciona una imagen más pequeña.`);
      }
    }
    total += output.size;
    if (total > UPLOAD_POLICY.maxTotalBytes) throw new Error(`Los archivos adjuntos superan los ${UPLOAD_POLICY.maxTotalBytes / (1024 * 1024)} MB.`);
    prepared.push(output);
  }
  return prepared;
}
