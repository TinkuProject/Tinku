import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tinkuapp/controllers/guides/guide_controller.dart';
import 'package:tinkuapp/controllers/discount/discount_controller.dart';
import 'package:tinkuapp/controllers/home/home_dashboard_controller.dart';
import 'package:tinkuapp/controllers/transport/public_transport_routes_controller.dart';
import 'package:tinkuapp/models/guide_model.dart';
import 'package:tinkuapp/services/auth_service.dart';
import 'package:tinkuapp/services/home_dashboard_service.dart';
import 'package:tinkuapp/services/business_service.dart';
import 'package:tinkuapp/services/discount_service.dart';
import 'package:tinkuapp/services/media_service.dart';
import 'package:tinkuapp/services/system_config_service.dart';
import 'package:tinkuapp/services/transport_line_service.dart';
import 'package:tinkuapp/services/transport_route_service.dart';
import 'package:tinkuapp/views/support/guides_page.dart';
import 'package:tinkuapp/widgets/bars/filter_bar_businesses.dart';

void main() {
  for (final routes in [false, true]) {
    test(
      'leaving transport with a pending ${routes ? 'route' : 'line'} request is safe',
      () async {
        final response = Completer<http.Response>();
        var requests = 0;
        final client = MockClient((_) {
          requests++;
          return response.future;
        });
        await http.runWithClient(() async {
          final auth = AuthService(client: client);
          final controller = PublicTransportRoutesController(
            lineService: TransportLineService(auth),
            routeService: TransportRouteService(auth),
          );
          Future<void> load() =>
              routes ? controller.ensureRouteLoaded(1) : controller.loadLines();
          final pending = load();
          controller.dispose();
          response.complete(http.Response('[]', 200));
          await expectLater(pending, completes);
          await expectLater(load(), completes);
          expect(requests, 1);
        }, () => client);
        client.close();
      },
    );
  }

  for (final businessId in [0, 1]) {
    test(
      'leaving discounts during loading stops follow-up requests ($businessId)',
      () async {
        final response = Completer<http.Response>();
        var requests = 0;
        final client = MockClient((_) {
          requests++;
          return response.future;
        });
        await http.runWithClient(() async {
          final auth = AuthService(client: client);
          final controller = DiscountController(
            discountService: DiscountService(auth),
            businessService: BusinessService(auth),
            mediaService: MediaService(auth),
            systemConfigService: SystemConfigService(auth),
          );
          final pending = controller.loadActiveByBusiness(businessId);
          controller.dispose();
          response.complete(
            http.Response(
              jsonEncode([
                {
                  'id': 1,
                  'business_id': 1,
                  'discount_percent': 10,
                  'start_date': '2026-12-11T00:00:00Z',
                  'end_date': '2026-12-12T00:00:00Z',
                  'status': 'active',
                  'created_at': '2026-12-11T00:00:00Z',
                },
              ]),
              200,
            ),
          );
          await expectLater(pending, completes);
          await expectLater(
            controller.loadActiveByBusiness(businessId),
            completes,
          );
        }, () => client);
        expect(requests, 1);
        client.close();
      },
    );
  }

  test(
    'leaving the dashboard while its request is pending never notifies a disposed controller',
    () async {
      final response = Completer<http.Response>();
      final client = MockClient((_) => response.future);
      final controller = HomeDashboardController(
        HomeDashboardService(AuthService(client: client)),
      );
      final pending = controller.load();
      controller.dispose();
      response.complete(
        http.Response(jsonEncode({'mode': 'partner', 'partner': {}}), 200),
      );
      await expectLater(pending, completes);
      await expectLater(controller.load(), completes);
      client.close();
    },
  );

  testWidgets(
    'business filters fit an unbounded horizontal scroller at 320 px and enlarged text',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(320, 800);
      addTearDown(tester.view.resetDevicePixelRatio);
      addTearDown(tester.view.resetPhysicalSize);
      await tester.pumpWidget(
        MaterialApp(
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: const TextScaler.linear(2)),
            child: child!,
          ),
          home: Scaffold(
            body: FilterBarBusinesses(
              status: 'todos',
              order: 'desc',
              onStatus: (_) {},
              onOrder: (_) {},
            ),
          ),
        ),
      );
      expect(find.text('Todos'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  test(
    'contextual recommendations use module entry screens instead of incidental steps',
    () {
      final business = appGuides.firstWhere((g) => g.id == 'business');
      expect(business.steps.any((s) => s.screen == 'account'), isTrue);
      expect(business.entryScreens, contains('business-form'));
      expect(business.entryScreens, isNot(contains('account')));
      final account = appGuides.firstWhere((g) => g.id == 'account');
      expect(account.entryScreens, containsAll(['account', 'notifications']));
    },
  );

  testWidgets(
    'the help center presents the current module before other guides',
    (tester) async {
      SharedPreferences.setMockInitialValues({});
      final controller = GuideController();
      await controller.setIdentity('demo', 'partner');
      addTearDown(controller.dispose);
      await tester.pumpWidget(
        ChangeNotifierProvider.value(
          value: controller,
          child: MaterialApp(
            onGenerateRoute: (_) => MaterialPageRoute<void>(
              settings: const RouteSettings(arguments: 'business-form'),
              builder: (_) => const GuidesPage(),
            ),
          ),
        ),
      );
      await tester.pump();
      final business = appGuides.firstWhere((g) => g.id == 'business');
      expect(find.text('Guías de esta sección'), findsOneWidget);
      expect(find.text(business.title), findsOneWidget);
      expect(
        tester.getTopLeft(find.text('Guías de esta sección')).dy,
        lessThan(tester.getTopLeft(find.text(business.title)).dy),
      );
      await tester.scrollUntilVisible(
        find.text('Otros recorridos'),
        180,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('Otros recorridos'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
    },
  );
}
