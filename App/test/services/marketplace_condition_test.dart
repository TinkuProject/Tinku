import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_image_compress/flutter_image_compress.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:provider/provider.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tinkuapp/core/session_manager.dart';
import 'package:tinkuapp/models/marketplace_model.dart';
import 'package:tinkuapp/providers/user_provider.dart';
import 'package:tinkuapp/services/auth_service.dart';
import 'package:tinkuapp/services/marketplace_service.dart';
import 'package:tinkuapp/services/upload_preparation.dart';
import 'package:tinkuapp/services/user_service.dart';
import 'package:tinkuapp/services/push_notification_service.dart';
import 'package:tinkuapp/views/marketplace/marketplace_sales_orders_page.dart';
import 'package:tinkuapp/views/marketplace/my_marketplace_orders_page.dart';
import 'package:tinkuapp/widgets/marketplace/order_condition_photo.dart';

class _Compressor extends FlutterImageCompressPlatform {
  bool fail = false;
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
    if (fail) throw const FormatException('Invalid image');
    return Uint8List.fromList([1, 2, 3]);
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late Directory temp;
  late _Compressor compressor;
  final originalCompressor = FlutterImageCompressPlatform.instance;
  setUp(() async {
    FlutterSecureStorage.setMockInitialValues({});
    SharedPreferences.setMockInitialValues({});
    SessionManager.clear();
    temp = await Directory.systemTemp.createTemp('tinku_order_condition_');
    compressor = _Compressor();
    FlutterImageCompressPlatform.instance = compressor;
  });
  tearDown(() async {
    FlutterImageCompressPlatform.instance = originalCompressor;
    SessionManager.clear();
    expect(temp.absolute.path, startsWith(Directory.systemTemp.absolute.path));
    expect(
      temp.uri.pathSegments.where((p) => p.isNotEmpty).last,
      startsWith('tinku_order_condition_'),
    );
    await temp.delete(recursive: true);
  });

  test(
    'old orders remain compatible; evidence metadata is parsed with warehouse pickup code',
    () {
      final old = MarketplaceOrderModel.fromJson({'id': 1});
      expect(old.conditionPhotoUrl, isNull);
      final order = MarketplaceOrderModel.fromJson({
        'id': 2,
        'fulfillment': 'warehouse_delivery',
        'status': 'ready_for_pickup',
        'pickup_code': 'TK-123',
        'condition_photo_url': 'https://example.test/signed',
        'condition_photo_uploaded_at': '2026-12-03T10:00:00Z',
        'condition_photo_uploaded_by': 'owner',
      });
      expect(order.pickupCode, 'TK-123');
      expect(order.conditionPhotoUploadedBy, 'owner');
      expect(order.conditionPhotoUploadedAt, DateTime.utc(2026, 12, 3, 10));
      expect(order.conditionPhotoUrl, contains('/signed'));
    },
  );

  test('both pickup flows can become ready with JSON and no photo', () async {
    final requests = <http.Request>[];
    final auth = AuthService(
      client: MockClient((request) async {
        requests.add(request);
        return http.Response('{}', 200);
      }),
    );
    final service = MarketplaceService(auth);
    await service.markWarehouseOrderReady(41);
    await service.updateSalesOrderStatus(42, 'ready_for_pickup');
    expect(requests.map((r) => r.method), everyElement('PATCH'));
    expect(requests[0].url.path, endsWith('/orders/warehouse/41/ready'));
    expect(requests[1].url.path, endsWith('/orders/sales/42/status'));
    expect(jsonDecode(requests[1].body), {'status': 'ready_for_pickup'});
    expect(requests[0].headers['content-type'], contains('application/json'));
  });

  test(
    'both pickup flows send image and status in the same multipart request',
    () async {
      var calls = 0;
      final auth = AuthService(
        client: MockClient((request) async {
          calls++;
          expect(request.method, 'PATCH');
          expect(
            request.headers['content-type'],
            contains('multipart/form-data'),
          );
          final body = latin1.decode(request.bodyBytes);
          expect(body, contains('name="data"'));
          expect(body, contains('name="files"; filename="condition.jpg"'));
          if (calls == 2) expect(body, contains('ready_for_pickup'));
          return http.Response('{}', 200);
        }),
      );
      final photo = XFile(
        (await File('${temp.path}/condition.png').writeAsBytes([3, 2, 1])).path,
      );
      final service = MarketplaceService(auth);
      await service.markWarehouseOrderReady(41, conditionPhoto: photo);
      await service.updateSalesOrderStatus(
        42,
        'ready_for_pickup',
        conditionPhoto: photo,
      );
      expect(calls, 2);
    },
  );

  test(
    'multipart request and authorization are rebuilt after token refresh',
    () async {
      var uploads = 0, refreshes = 0;
      final refreshed = _token('new');
      final auth = AuthService(
        client: MockClient((request) async {
          if (request.url.path.endsWith('/auth/refresh')) {
            refreshes++;
            return http.Response(
              jsonEncode({
                'session': {
                  'access_token': refreshed,
                  'refresh_token': 'rotated',
                },
              }),
              200,
            );
          }
          uploads++;
          expect(
            latin1.decode(request.bodyBytes),
            contains('filename="condition.jpg"'),
          );
          expect(
            request.headers['authorization'],
            'Bearer ${uploads == 1 ? _token('old') : refreshed}',
          );
          return http.Response('{}', uploads == 1 ? 401 : 200);
        }),
      );
      auth.restoreSession(accessToken: _token('old'), refreshToken: 'refresh');
      final photo = XFile(
        (await File('${temp.path}/condition.png').writeAsBytes([3, 2, 1])).path,
      );
      await MarketplaceService(
        auth,
      ).markWarehouseOrderReady(1, conditionPhoto: photo);
      expect(uploads, 2);
      expect(refreshes, 1);
    },
  );

  test(
    'non-image, corrupt image and excessive files are rejected before sending readiness',
    () async {
      var calls = 0;
      final service = MarketplaceService(
        AuthService(
          client: MockClient((_) async {
            calls++;
            return http.Response('{}', 200);
          }),
        ),
      );
      final pdf = XFile(
        (await File('${temp.path}/document.pdf').writeAsBytes([1])).path,
      );
      await expectLater(
        service.markWarehouseOrderReady(1, conditionPhoto: pdf),
        throwsA(isA<ApiException>()),
      );
      final photo = XFile(
        (await File('${temp.path}/condition.png').writeAsBytes([1])).path,
      );
      compressor.fail = true;
      await expectLater(
        service.markWarehouseOrderReady(1, conditionPhoto: photo),
        throwsA(isA<ApiException>()),
      );
      await expectLater(
        UploadPreparation.prepare([
          photo,
          photo,
        ], context: 'marketplace_order_evidence'),
        throwsA(isA<ApiException>()),
      );
      expect(calls, 0);
    },
  );

  testWidgets(
    'optional-photo sheet prevents duplicate confirmation and closes on success',
    (tester) async {
      final finished = Completer<void>();
      var calls = 0;
      await tester.pumpWidget(
        MaterialApp(
          home: Builder(
            builder: (context) => Scaffold(
              body: TextButton(
                onPressed: () => showModalBottomSheet<bool>(
                  context: context,
                  isScrollControlled: true,
                  builder: (_) => OrderReadySheet(
                    onConfirm: (photo) async {
                      expect(photo, isNull);
                      calls++;
                      await finished.future;
                    },
                  ),
                ),
                child: const Text('Abrir'),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Abrir'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Confirmar pedido listo'));
      await tester.tap(find.text('Confirmar pedido listo'));
      await tester.pump();
      expect(calls, 1);
      expect(find.text('Guardando...'), findsOneWidget);
      await tester.tap(find.text('Guardando...'));
      await tester.pump();
      expect(calls, 1);
      finished.complete();
      await tester.pumpAndSettle();
      expect(find.byType(OrderReadySheet), findsNothing);
    },
  );

  testWidgets(
    'failed confirmation stays open for retry at narrow width and large text',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(320, 900);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      var calls = 0;
      await tester.pumpWidget(
        MaterialApp(
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: const TextScaler.linear(2)),
            child: child!,
          ),
          home: Scaffold(
            body: OrderReadySheet(
              onConfirm: (_) async {
                calls++;
                throw ApiException(503, '{}');
              },
            ),
          ),
        ),
      );
      await tester.ensureVisible(find.text('Confirmar pedido listo'));
      await tester.tap(find.text('Confirmar pedido listo'));
      await tester.pumpAndSettle();
      expect(calls, 1);
      expect(find.byType(OrderReadySheet), findsOneWidget);
      expect(find.text('Confirmar pedido listo'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'buyer sees the warehouse pickup code and QR when the order is ready',
    (tester) async {
      final auth = AuthService(
        client: MockClient(
          (_) async => http.Response(
            jsonEncode([
              {
                'id': 31,
                'status': 'ready_for_pickup',
                'fulfillment': 'warehouse_delivery',
                'pickup_code': 'TK-0123456789ABCDEF',
                'pickup_expires_at': DateTime.now()
                    .add(const Duration(days: 7))
                    .toIso8601String(),
              },
            ]),
            200,
          ),
        ),
      );
      final provider = UserProvider(
        authService: auth,
        userService: UserService(auth),
        pushNotificationService: PushNotificationService(auth),
      );
      await tester.pumpWidget(
        ChangeNotifierProvider.value(
          value: provider,
          child: const MaterialApp(home: MyMarketplaceOrdersPage()),
        ),
      );
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(find.text('Código de retiro'), 200);
      expect(find.text('TK-0123456789ABCDEF'), findsOneWidget);
      expect(find.byType(QrImageView), findsOneWidget);
      await tester.pumpWidget(const SizedBox.shrink());
      provider.dispose();
    },
  );

  testWidgets(
    'warehouse order displays a ready action and then a visible QR validation action',
    (tester) async {
      var ready = false;
      final auth = AuthService(
        client: MockClient((request) async {
          if (request.method == 'PATCH') {
            ready = true;
            return http.Response('{}', 200);
          }
          return http.Response(
            jsonEncode([
              {
                'id': 31,
                'status': ready ? 'ready_for_pickup' : 'paid',
                'fulfillment': 'warehouse_delivery',
                'pickup_expires_at': DateTime.now()
                    .add(const Duration(days: 7))
                    .toIso8601String(),
              },
            ]),
            200,
          );
        }),
      );
      final provider = UserProvider(
        authService: auth,
        userService: UserService(auth),
        pushNotificationService: PushNotificationService(auth),
      );
      addTearDown(provider.dispose);
      await tester.pumpWidget(
        ChangeNotifierProvider.value(
          value: provider,
          child: const MaterialApp(
            home: MarketplaceSalesOrdersPage(warehouseOrders: true),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Marcar listo para retirar'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Confirmar pedido listo'));
      await tester.tap(find.text('Confirmar pedido listo'));
      await tester.pumpAndSettle();
      expect(ready, true);
      expect(find.text('Validar retiro con QR o código'), findsOneWidget);
      expect(find.text('Registrar estado del producto'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
}

String _token(String marker) {
  final payload = base64Url.encode(
    utf8.encode(
      jsonEncode({
        'sub': 'buyer',
        'marker': marker,
        'exp':
            DateTime.now()
                .add(const Duration(hours: 1))
                .millisecondsSinceEpoch ~/
            1000,
      }),
    ),
  );
  return 'header.$payload.signature';
}
