import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter_image_compress/flutter_image_compress.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:tinkuapp/services/auth_service.dart';
import 'package:tinkuapp/services/base_service.dart';
import 'package:tinkuapp/services/creation_request.dart';
import 'package:tinkuapp/services/payment_service.dart';
import 'package:tinkuapp/models/payment_model.dart';
import 'package:tinkuapp/core/enums.dart';

class _Compressor extends FlutterImageCompressPlatform {
  bool fail = false;
  int calls = 0;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);

  @override
  Future<Uint8List> compressWithList(
    Uint8List image, {
    int minWidth = 1920,
    int minHeight = 1080,
    int quality = 95,
    int rotate = 0,
    int inSampleSize = 1,
    bool autoCorrectionAngle = true,
    CompressFormat format = CompressFormat.jpeg,
    bool keepExif = false,
  }) async {
    calls++;
    if (fail) throw const FormatException('Corrupt image');
    return Uint8List.fromList([1, 2, 3]);
  }
}

class _EntityService extends BaseService<Map<String, dynamic>> {
  _EntityService(http.Client client)
      : super('businesses', AuthService(client: client), client: client);
  @override
  Map<String, dynamic> fromJson(Map<String, dynamic> json) => json;
  @override
  Map<String, dynamic> toJson(Map<String, dynamic> model) => model;
  @override
  Future<Map<String, String>> headers() async => {
        'Authorization': 'Bearer test',
        'Content-Type': 'application/json',
      };
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late Directory temp;
  late _Compressor compressor;
  final originalPlatform = FlutterImageCompressPlatform.instance;
  setUp(() async {
    temp = await Directory.systemTemp.createTemp('tinku_creation_');
    compressor = _Compressor();
    FlutterImageCompressPlatform.instance = compressor;
  });
  tearDown(() async {
    FlutterImageCompressPlatform.instance = originalPlatform;
    await temp.delete(recursive: true);
  });

  test('corrupt images and oversized originals fail before sending a creation',
      () async {
    var requests = 0;
    final service = _EntityService(MockClient((_) async {
      requests++;
      return http.Response('{"id":1}', 201);
    }));
    final image = await File('${temp.path}/image.png').writeAsBytes([1, 2, 3]);
    compressor.fail = true;
    await expectLater(
        service.createWithFiles({'name': 'Example'},
            files: [XFile(image.path)], creation: CreationRequest()),
        throwsA(isA<ApiException>()));
    compressor.fail = false;
    final handle = await image.open(mode: FileMode.write);
    await handle.truncate(20 * 1024 * 1024 + 1);
    await handle.close();
    await expectLater(
        service.createWithFiles({'name': 'Example'},
            files: [XFile(image.path)], creation: CreationRequest()),
        throwsA(isA<ApiException>()));
    expect(requests, 0);
  });

  test(
      'images and data travel in one multipart request and retries keep the key',
      () async {
    final keys = <String?>[];
    final service = _EntityService(MockClient((request) async {
      keys.add(request.headers['Idempotency-Key']);
      final body = latin1.decode(request.bodyBytes);
      expect(request.headers['content-type'], contains('multipart/form-data'));
      expect(body, contains('name="data"'));
      expect(body, contains('filename="photo.jpg"'));
      expect(body, contains('"name":"Example"'));
      return http.Response('{"id":71}', keys.length == 1 ? 503 : 201);
    }));
    final image = await File('${temp.path}/photo.png').writeAsBytes([4, 5, 6]);
    final creation = CreationRequest();
    Future<Map<String, dynamic>> save() =>
        service.createWithFiles({'name': 'Example'},
            files: [XFile(image.path)], creation: creation);
    await expectLater(save(), throwsA(isA<ApiException>()));
    expect((await save())['id'], 71);
    expect(keys[0], isNotEmpty);
    expect(keys[0], keys[1]);
    expect(compressor.calls, 2);
  });

  test(
      'creation without images uses JSON and changed drafts receive another key',
      () async {
    final keys = <String?>[];
    final service = _EntityService(MockClient((request) async {
      keys.add(request.headers['Idempotency-Key']);
      expect(request.headers['content-type'], contains('application/json'));
      expect(jsonDecode(request.body),
          containsPair('name', startsWith('Example')));
      return http.Response('{"id":72}', 201);
    }));
    final creation = CreationRequest();
    await service
        .createWithFiles({'name': 'Example'}, files: [], creation: creation);
    await service
        .createWithFiles({'name': 'Example 2'}, files: [], creation: creation);
    expect(keys[0], isNot(keys[1]));
    expect(compressor.calls, 0);
  });

  test('manual payment sends its proof and review target in one creation',
      () async {
    var calls = 0;
    final client = MockClient((request) async {
      calls++;
      final body = latin1.decode(request.bodyBytes);
      final json =
          RegExp(r'\r\n\r\n(\{[^\r\n]+\})\r\n').firstMatch(body)!.group(1)!;
      final payload = jsonDecode(json) as Map<String, dynamic>;
      expect(
          payload['payment_request'], {'type': 'coin_purchase', 'targetId': 9});
      expect(body, contains('filename="proof.jpg"'));
      expect(request.url.path, '/payments');
      return http.Response(
          jsonEncode({
            'id': 73,
            'user_id': 'test',
            'method': 'qr',
            'status': 'pending',
            'amount': 10,
            'currency': 'BOB',
            'type': 'coin_purchase',
            'created_at': '2026-12-01T10:00:00Z',
          }),
          201);
    });
    final proof = await File('${temp.path}/proof.png').writeAsBytes([1, 2, 3]);
    final service = PaymentService(AuthService(client: client), client: client);
    final payment = await service.createPaymentWithProof(
      CreatePaymentModel(
          amount: 10,
          method: PaymentMethod.qr,
          type: PaymentType.coin_purchase),
      proof: XFile(proof.path),
      creation: CreationRequest(),
      targetId: 9,
    );
    expect(payment.id, 73);
    expect(calls, 1);
  });
}
