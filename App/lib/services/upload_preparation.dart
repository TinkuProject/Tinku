import 'package:flutter_image_compress/flutter_image_compress.dart';
import 'package:http/http.dart' as http;

import 'auth_service.dart';

class UploadPreparation {
  static const maxFiles = 6;
  static const maxImageBytes = 20 * 1024 * 1024;
  static const maxDocumentBytes = 10 * 1024 * 1024;
  static const maxTotalBytes = 60 * 1024 * 1024;
  static const imageExtensions = {'jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'};

  static Future<List<http.MultipartFile>> prepare(List<XFile> files) async {
    if (files.length > maxFiles) {
      throw ApiException(400, 'Puedes adjuntar hasta $maxFiles archivos.');
    }
    final result = <http.MultipartFile>[];
    var total = 0;
    for (final file in files) {
      final name = file.name.replaceAll('\\', '/').split('/').last;
      final extension = name.split('.').last.toLowerCase();
      final isImage = imageExtensions.contains(extension);
      final maxSize = isImage
          ? maxImageBytes
          : extension == 'pdf'
              ? maxDocumentBytes
              : extension == 'mp4'
                  ? 50 * 1024 * 1024
                  : 0;
      if (maxSize == 0) {
        throw ApiException(
            400, 'Formato no admitido: $name. Usa JPG, PNG, WebP, HEIC o PDF.');
      }
      final length = await file.length();
      if (length == 0 || length > maxSize) {
        throw ApiException(413,
            '$name supera el límite de ${maxSize ~/ (1024 * 1024)} MB o está vacío.');
      }
      var bytes = await file.readAsBytes();
      var filename = name;
      if (isImage) {
        try {
          bytes = await FlutterImageCompress.compressWithList(
            bytes,
            minWidth: 1600,
            minHeight: 1600,
            quality: 82,
            format: CompressFormat.jpeg,
            keepExif: false,
          );
        } catch (_) {
          throw ApiException(
              400, 'No se pudo leer $name. Selecciona otra imagen.');
        }
        if (bytes.isEmpty || bytes.length > 5 * 1024 * 1024) {
          throw ApiException(400,
              'No se pudo preparar $name. Selecciona una imagen más pequeña.');
        }
        filename = '${name.replaceFirst(RegExp(r'\.[^.]+$'), '')}.jpg';
      }
      total += bytes.length;
      if (total > maxTotalBytes) {
        throw ApiException(413, 'Los archivos adjuntos superan los 60 MB.');
      }
      result.add(
          http.MultipartFile.fromBytes('files', bytes, filename: filename));
    }
    return result;
  }
}
