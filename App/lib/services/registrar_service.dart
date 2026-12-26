import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:image_picker/image_picker.dart';
import 'api_http_client.dart';
import 'auth_service.dart';
import 'base_service.dart';
import 'creation_request.dart';
import 'upload_preparation.dart';

class RegistrarService extends BaseService<Map<String, dynamic>> {
  RegistrarService(AuthService auth) : super('business-registrations', auth);
  @override
  Map<String, dynamic> fromJson(Map<String, dynamic> json) => json;
  @override
  Map<String, dynamic> toJson(Map<String, dynamic> model) => model;

  Future<dynamic> call(
    String path, {
    String method = 'GET',
    Map<String, dynamic>? body,
  }) async {
    final response = await request(() async {
      final upload = http.Request(method, Uri.parse('$baseUrl$path'))
        ..headers.addAll(await headers());
      if (body != null) upload.body = jsonEncode(body);
      return http.Response.fromStream(await client.send(upload));
    });
    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> saveDraft({
    int? id,
    required Map<String, dynamic> data,
    required List<XFile> files,
    required CreationRequest creation,
  }) async {
    final key = await creation.keyFor(data, files);
    final response = await request(() async {
      final upload =
          http.MultipartRequest(
              id == null ? 'POST' : 'PUT',
              Uri.parse('$baseUrl/$endpoint${id == null ? '' : '/$id'}'),
            )
            ..headers.addAll((await headers())..remove('Content-Type'))
            ..headers['Idempotency-Key'] = key
            ..headers[ApiHttpClient.timeoutSecondsHeader] = '90'
            ..fields['data'] = jsonEncode(data)
            ..files.addAll(
              await UploadPreparation.prepare(
                files,
                context: 'registration_photo',
              ),
            );
      return http.Response.fromStream(await client.send(upload));
    });
    return Map<String, dynamic>.from(jsonDecode(response.body));
  }

  Future<void> evidence(int id, XFile file) async {
    await request(() async {
      final files = await UploadPreparation.prepare([
        file,
      ], context: 'registration_evidence');
      final prepared = files.single;
      final upload =
          http.MultipartRequest(
              'POST',
              Uri.parse('$baseUrl/$endpoint/$id/evidence'),
            )
            ..headers.addAll((await headers())..remove('Content-Type'))
            ..headers[ApiHttpClient.timeoutSecondsHeader] = '90'
            ..files.add(
              http.MultipartFile(
                'file',
                prepared.finalize(),
                prepared.length,
                filename: prepared.filename,
                contentType: prepared.contentType,
              ),
            );
      return http.Response.fromStream(await client.send(upload));
    });
  }
}
