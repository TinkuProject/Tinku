import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tinkuapp/controllers/guides/guide_controller.dart';
import 'package:tinkuapp/core/navigation.dart';
import 'package:tinkuapp/models/guide_model.dart';
import 'package:tinkuapp/models/user_model.dart';
import 'package:tinkuapp/providers/user_provider.dart';
import 'package:tinkuapp/services/auth_service.dart';
import 'package:tinkuapp/services/push_notification_service.dart';
import 'package:tinkuapp/services/user_service.dart';
import 'package:tinkuapp/views/marketplace/marketplace_page.dart';
import 'package:tinkuapp/views/marketplace/my_marketplace_orders_page.dart';
import 'package:tinkuapp/views/marketplace/marketplace_sales_orders_page.dart';
import 'package:tinkuapp/views/user/menu.dart';
import 'package:tinkuapp/widgets/guides/guide_widgets.dart';

Future<void> frames(WidgetTester tester, [int count = 12]) async {
  for (var i = 0; i < count; i++) {
    await tester.pump(const Duration(milliseconds: 120));
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() async {
    FlutterSecureStorage.setMockInitialValues({});
    SharedPreferences.setMockInitialValues({});
    await initializeDateFormatting('es');
  });
  late AuthService auth;
  late UserProvider user;
  late GuideController guides;
  final requests = <http.Request>[];

  Future<void> setup(String role, Object Function(Uri) response) async {
    requests.clear();
    auth = AuthService(
      client: MockClient((request) async {
        requests.add(request);
        return http.Response(
          jsonEncode(response(request.url)),
          200,
          headers: {'content-type': 'application/json'},
        );
      }),
    );
    user = UserProvider(
      authService: auth,
      userService: UserService(auth),
      pushNotificationService: PushNotificationService(auth),
    );
    if (role != 'guest') {
      user.updateLocally(
        UserModel.fromJson({
          'id': 'demo-$role',
          'username': role,
          'email': '$role@test.local',
          'role': role,
          'status': 'active',
          'created_at': '2026-01-01T00:00:00Z',
        }),
      );
    }
    guides = GuideController();
    await guides.setIdentity(user.user?.id, role);
  }

  Widget host(Widget screen) => MultiProvider(
    providers: [
      Provider<AuthService>.value(value: auth),
      ChangeNotifierProvider<UserProvider>.value(value: user),
      ChangeNotifierProvider<GuideController>.value(value: guides),
    ],
    child: MaterialApp(
      navigatorKey: navigatorKey,
      navigatorObservers: [guides.observer],
      builder: (_, child) => GuideHost(child: child!),
      home: screen,
    ),
  );
  Future<void> dispose(WidgetTester tester) async {
    guides.pause();
    await tester.pumpWidget(const SizedBox.shrink());
    guides.dispose();
    user.dispose();
    auth.client.close();
  }

  test(
    'detailed steps name actual sections instead of whole-screen content',
    () {
      for (final guide in appGuides) {
        expect(guide.version, greaterThanOrEqualTo(2));
        expect(
          guide.steps.where((s) => s.target == 'content'),
          isEmpty,
          reason: guide.id,
        );
      }
      final business = appGuides.firstWhere((g) => g.id == 'business');
      expect(
        business.steps
            .where((s) => s.screen == 'business-form')
            .map((s) => s.target),
        containsAll(['basics', 'location', 'hours', 'media', 'submit']),
      );
      final marketplace = appGuides.firstWhere((g) => g.id == 'marketplace');
      expect(
        marketplace.steps.any((s) => s.targetId == 'checkout.total'),
        isTrue,
      );
      expect(
        marketplace.steps.any((s) => s.targetId == 'orders.pickup'),
        isTrue,
      );
    },
  );

  testWidgets(
    'real account controls exist for both responsive branches and every signed role',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetDevicePixelRatio);
      addTearDown(tester.view.resetPhysicalSize);
      for (final width in [320.0, 600.0]) {
        tester.view.physicalSize = Size(width, 1000);
        for (final role in ['user', 'partner', 'admin', 'master']) {
          await setup(role, (_) => []);
          await tester.pumpWidget(host(const UserOverviewPage()));
          await frames(tester);
          expect(
            guides.target('account.profile'),
            isNotNull,
            reason: '$role/$width',
          );
          expect(
            guides.target('account.edit'),
            isNotNull,
            reason: '$role/$width',
          );
          if (role != 'user') {
            for (final id in [
              'account.presence',
              'account.catalogue',
              if (role != 'partner') 'account.administration',
            ]) {
              expect(guides.target(id), isNotNull, reason: '$id/$width');
            }
          }
          final guide = appGuides.firstWhere((g) => g.id == 'account');
          unawaited(guides.start(guide, restart: true));
          await frames(tester);
          unawaited(guides.next());
          await frames(tester);
          expect(guides.resolvedTargetId, 'account.edit');
          expect(guides.fallbackMessage, isNull);
          final error = tester.takeException();
          expect(error, isNull, reason: '$role/$width');
          await dispose(tester);
        }
      }
    },
  );

  final product = {
    'id': 1,
    'product_id': 1,
    'business_id': 1,
    'business_owner_id': 'other-owner',
    'product_name': 'Producto existente',
    'business_name': 'Negocio existente',
    'published_stock': 4,
    'display_unit_tinku_price': 10,
    'status': 'active',
  };
  final fulfillment = {
    'business_id': 1,
    'options': {'pickup_in_store': true, 'warehouse_delivery': true},
    'warehouses': [
      {
        'id': 4,
        'name': 'Almacén autorizado',
        'validated': true,
        'status': 'active',
      },
    ],
  };

  testWidgets(
    'real checkout preview shows quantity, pickup alternatives and total but cannot buy',
    (tester) async {
      await setup(
        'user',
        (uri) => uri.path.contains('publications') ? [product] : fulfillment,
      );
      await tester.pumpWidget(
        host(const MarketplaceGuideExample(checkout: true)),
      );
      await frames(tester);
      for (final id in [
        'checkout.quantity',
        'checkout.store',
        'checkout.warehouse',
        'checkout.total',
      ]) {
        expect(guides.target(id), isNotNull, reason: id);
      }
      final button = find.ancestor(
        of: find.text('Confirmar compra'),
        matching: find.byWidgetPredicate((widget) => widget is ElevatedButton),
      );
      expect(tester.widget<ElevatedButton>(button).onPressed, isNull);
      expect(requests.every((r) => r.method == 'GET'), isTrue);
      expect(tester.takeException(), isNull);
      await dispose(tester);
    },
  );

  testWidgets(
    'empty real catalog explains unavailable example without fabricating checkout',
    (tester) async {
      await setup('user', (_) => []);
      await tester.pumpWidget(
        host(const MarketplaceGuideExample(checkout: true)),
      );
      await frames(tester);
      expect(guides.target('checkout.empty'), isNotNull);
      expect(guides.target('checkout.total'), isNull);
      expect(find.text('Confirmar compra'), findsNothing);
      expect(requests.every((r) => r.method == 'GET'), isTrue);
      await dispose(tester);
    },
  );

  testWidgets(
    'real orders distinguish a valid pickup panel from expired and missing orders',
    (tester) async {
      for (final state in ['valid', 'expired', 'empty']) {
        final expiry = DateTime.now()
            .add(Duration(days: state == 'expired' ? -1 : 1))
            .toIso8601String();
        await setup(
          'user',
          (_) => state == 'empty'
              ? []
              : [
                  {
                    'id': 1,
                    'status': 'ready_for_pickup',
                    'pickup_code': 'LOCAL-ONLY-EXAMPLE',
                    'pickup_expires_at': expiry,
                    'items': [],
                    'deliveries': [],
                  },
                ],
        );
        await tester.pumpWidget(host(const MyMarketplaceOrdersPage()));
        await frames(tester);
        expect(
          guides.target('orders.tracking'),
          state == 'empty' ? isNull : isNotNull,
        );
        expect(
          guides.target('orders.empty'),
          state == 'empty' ? isNotNull : isNull,
        );
        expect(
          guides.target('orders.pickup'),
          state == 'valid' ? isNotNull : isNull,
          reason: state,
        );
        expect(requests.every((r) => r.method == 'GET'), isTrue);
        expect(tester.takeException(), isNull);
        await dispose(tester);
      }
    },
  );

  for (final warehouse in [false, true]) {
    testWidgets(
      'preparation and optional photo highlight real order buttons (warehouse=$warehouse)',
      (tester) async {
        final screen = warehouse ? 'warehouse-orders' : 'sales-orders';
        await setup(
          'partner',
          (_) => [
            {
              'id': 1,
              'status': 'delivered',
              'fulfillment': warehouse ? 'warehouse_delivery' : 'pickup',
            },
            {
              'id': 2,
              'status': 'ready_for_pickup',
              'fulfillment': warehouse ? 'warehouse_delivery' : 'pickup',
              'pickup_expires_at': DateTime.now()
                  .add(const Duration(days: 1))
                  .toIso8601String(),
            },
            {
              'id': 3,
              'status': 'paid',
              'fulfillment': warehouse ? 'warehouse_delivery' : 'pickup',
            },
          ],
        );
        await tester.pumpWidget(
          host(MarketplaceSalesOrdersPage(warehouseOrders: warehouse)),
        );
        await frames(tester);
        final guide = GuideDefinition({
          'id': 'order-buttons',
          'version': 2,
          'title': 'Pedido',
          'summary': 'Controles',
          'platforms': {
            'app': {
              'roles': ['partner'],
              'steps': [
                for (final target in ['preparation', 'condition'])
                  {
                    'id': target,
                    'screen': screen,
                    'target': target,
                    'title': target,
                    'body': 'Consulta sin ejecutar.',
                  },
              ],
            },
          },
        });
        unawaited(guides.start(guide, restart: true));
        await frames(tester, 30);
        expect(guides.resolvedTargetId, '$screen.preparation');
        expect(
          find.descendant(
            of: find.byKey(guides.target('$screen.preparation')!),
            matching: find.text(
              warehouse ? 'Marcar listo para retirar' : 'Comenzar preparación',
            ),
          ),
          findsOneWidget,
        );
        unawaited(guides.next());
        await frames(tester, 30);
        expect(guides.resolvedTargetId, '$screen.condition');
        expect(
          find.descendant(
            of: find.byKey(guides.target('$screen.condition')!),
            matching: find.text('Registrar estado del producto'),
          ),
          findsOneWidget,
        );
        expect(requests.every((r) => r.method == 'GET'), isTrue);
        expect(tester.takeException(), isNull);
        await dispose(tester);
      },
    );
  }
}
