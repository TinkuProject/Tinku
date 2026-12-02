export const MAX_UPLOAD_FILES = 6;

export async function prepareUploadFiles(files = []) {
  const list = Array.from(files);
  if (list.length > MAX_UPLOAD_FILES) throw new Error('Puedes adjuntar hasta 6 archivos.');
  const prepared = [];
  let total = 0;
  for (const file of list) {
    const isImage = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
    const max = isImage ? 20 : file.type === 'application/pdf' ? 10 : file.type === 'video/mp4' ? 50 : 0;
    if (!max) throw new Error('Formato no admitido. Usa JPG, PNG, WebP o PDF.');
    if (!file.size || file.size > max * 1024 * 1024) {
      throw new Error(`${file.name} supera el límite de ${max} MB o está vacío.`);
    }
    let output = file;
    if (isImage) {
      let bitmap;
      try {
        bitmap = await createImageBitmap(file);
        const scale = Math.min(1, 1600 / bitmap.width, 1600 / bitmap.height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82));
        if (!blob) throw new Error('Invalid image');
        output = new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' });
      } catch {
        throw new Error(`No se pudo preparar ${file.name}. Selecciona otra imagen.`);
      } finally {
        bitmap?.close();
      }
      if (!output.size || output.size > 5 * 1024 * 1024) {
        throw new Error(`No se pudo preparar ${file.name} dentro del límite de 5 MB. Selecciona una imagen más pequeña.`);
      }
    }
    total += output.size;
    if (total > 60 * 1024 * 1024) throw new Error('Los archivos adjuntos superan los 60 MB.');
    prepared.push(output);
  }
  return prepared;
}
