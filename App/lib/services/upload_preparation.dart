import 'package:flutter_image_compress/flutter_image_compress.dart';
import 'package:http/http.dart' as http;

import 'auth_service.dart';
import '../models/media_policy.dart';

class UploadPreparation {
  static const maxFiles = UploadPolicy.maxFiles;
  static const maxImageBytes = UploadPolicy.maxImageOriginalBytes;
  static const maxDocumentBytes = UploadPolicy.maxDocumentBytes;
  static const maxTotalBytes = UploadPolicy.maxTotalBytes;
  static const imageExtensions = UploadPolicy.imageExtensions;

  static Future<List<http.MultipartFile>> prepare(
    List<XFile> files, {
    String? context,
  }) async {
    final allowedFiles = UploadPolicy.maxFilesFor(context);
    if (files.length > allowedFiles) {
      throw ApiException(400, 'Puedes adjuntar hasta $allowedFiles archivos.');
    }
    final result = <http.MultipartFile>[];
    var total = 0;
    for (final file in files) {
      final name = file.name.replaceAll('\\', '/').split('/').last;
      final extension = name.split('.').last.toLowerCase();
      final isImage = imageExtensions.contains(extension);
      final kind = isImage
          ? 'image'
          : UploadPolicy.documentExtensions.contains(extension)
          ? 'file'
          : 'video';
      final allowedTypes = UploadPolicy.contextMediaTypes[context];
      if (allowedTypes != null && !allowedTypes.contains(kind)) {
        throw ApiException(
          400,
          'El formato de $name no está permitido en esta sección.',
        );
      }
      final maxSize = isImage
          ? maxImageBytes
          : UploadPolicy.documentExtensions.contains(extension)
          ? maxDocumentBytes
          : UploadPolicy.videoExtensions.contains(extension)
          ? UploadPolicy.maxVideoBytes
          : 0;
      if (maxSize == 0) {
        throw ApiException(
          400,
          'Formato no admitido: $name. Usa JPG, PNG, WebP, HEIC o PDF.',
        );
      }
      final length = await file.length();
      if (length == 0 || length > maxSize) {
        throw ApiException(
          413,
          '$name supera el límite de ${maxSize ~/ (1024 * 1024)} MB o está vacío.',
        );
      }
      var bytes = await file.readAsBytes();
      var filename = name;
      if (isImage) {
        try {
          bytes = await FlutterImageCompress.compressWithList(
            bytes,
            minWidth: UploadPolicy.outputDimension,
            minHeight: UploadPolicy.outputDimension,
            quality: UploadPolicy.clientJpegQuality,
            format: CompressFormat.jpeg,
            keepExif: false,
          );
        } catch (_) {
          throw ApiException(
            400,
            'No se pudo leer $name. Selecciona otra imagen.',
          );
        }
        if (bytes.isEmpty || bytes.length > UploadPolicy.maxImageUploadBytes) {
          throw ApiException(
            400,
            'No se pudo preparar $name. Selecciona una imagen más pequeña.',
          );
        }
        filename = '${name.replaceFirst(RegExp(r'\.[^.]+$'), '')}.jpg';
      }
      total += bytes.length;
      if (total > maxTotalBytes) {
        throw ApiException(
          413,
          'Los archivos adjuntos superan los ${maxTotalBytes ~/ (1024 * 1024)} MB.',
        );
      }
      result.add(
        http.MultipartFile.fromBytes('files', bytes, filename: filename),
      );
    }
    return result;
  }
}
