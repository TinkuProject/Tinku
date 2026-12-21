import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:provider/provider.dart';
import 'package:tinkuapp/core/enums.dart';
import 'package:tinkuapp/models/home_dashboard_model.dart';
import 'package:tinkuapp/models/user_model.dart';
import 'package:tinkuapp/providers/user_provider.dart';
import 'package:tinkuapp/services/auth_service.dart';
import 'package:tinkuapp/services/push_notification_service.dart';
import 'package:tinkuapp/services/user_service.dart';
import 'package:tinkuapp/views/home/role_home_dashboard.dart';

void main() {
  test('interpreta el resumen administrativo agregado', () {
    final model = HomeDashboardModel.fromJson({
      'mode': 'admin',
      'admin': {
        'businesses': 2,
        'events': 3,
        'warehouses': 1,
        'claims': 4,
        'total': 10,
      },
    });

    expect(model.mode, 'admin');
    expect(model.admin?.total, 10);
    expect(model.admin?.claims, 4);
    expect(model.engagement, isEmpty);
  });

  for (final withEngagement in [false, true]) {
    testWidgets('el inicio de socio resiste 320 px y texto al 200% '
        '${withEngagement ? 'con' : 'sin'} métricas', (tester) async {
      await _pumpDashboard(tester, {
        'mode': 'partner',
        'partner': {
          'total_sales': 12,
          'active_sales': 3,
          'delivered_sales': 9,
          'active_publications': 5,
          'sold_out_publications': 1,
          'pending_tasks': 2,
        },
        'warehouse': {
          'owned': 1,
          'pending_receptions': 2,
          'incoming_shipments': 1,
          'pending_deliveries': 3,
        },
        if (withEngagement) 'engagement': _engagement,
      });

      expect(find.text('Tu actividad comercial'), findsOneWidget);
      expect(find.text('Ventas activas'), findsOneWidget);
      expect(tester.takeException(), isNull);

      await _scrollTo(tester, 'Operación de almacenes');
      if (withEngagement) {
        await _checkEngagement(tester);
      } else {
        await _scrollTo(tester, 'Gestionar almacenes');
        expect(find.text('Alcance y acciones · 30 días'), findsNothing);
      }
    });
  }

  testWidgets(
    'el inicio administrativo prioriza aprobaciones y permite ver métricas '
    'a 320 px y texto al 200%',
    (tester) async {
      await _pumpDashboard(tester, {
        'mode': 'admin',
        'admin': {
          'businesses': 2,
          'events': 3,
          'warehouses': 1,
          'claims': 4,
          'total': 10,
        },
        'engagement': _engagement,
      }, role: UserRole.admin);

      expect(find.text('Pendientes de aprobación'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await _checkEngagement(tester);
    },
  );
}

const _engagement = {
  'actions': {
    'impression': 24,
    'boost_impression': 8,
    'whatsapp': 4,
    'directions': 3,
    'website': 2,
    'marketplace': 1,
  },
  'detail_views': 12,
  'delivered_orders': 5,
};

Future<void> _scrollTo(WidgetTester tester, String label) async {
  await tester.scrollUntilVisible(
    find.text(label),
    400,
    scrollable: find.byType(Scrollable).first,
    maxScrolls: 50,
  );
  expect(find.text(label), findsOneWidget);
  expect(tester.takeException(), isNull);
}

Future<void> _checkEngagement(WidgetTester tester) async {
  await _scrollTo(tester, 'Alcance y acciones · 30 días');
  const metrics = {
    'Tarjetas vistas': '24',
    'Exposición con impulso': '8',
    'Aperturas de ficha y productos': '12',
    'Clics en WhatsApp': '4',
    'Cómo llegar': '3',
    'Clics en sitio web': '2',
    'Accesos a Marketplace': '1',
    'Pedidos entregados': '5',
  };
  for (final metric in metrics.entries) {
    await _scrollTo(tester, metric.key);
    final card = find
        .ancestor(of: find.text(metric.key), matching: find.byType(Column))
        .first;
    expect(
      find.descendant(of: card, matching: find.text(metric.value)),
      findsOneWidget,
    );
  }
}

Future<void> _pumpDashboard(
  WidgetTester tester,
  Map<String, dynamic> payload, {
  UserRole role = UserRole.partner,
}) async {
  tester.view.devicePixelRatio = 1;
  tester.view.physicalSize = const Size(320, 900);
  addTearDown(tester.view.resetDevicePixelRatio);
  addTearDown(tester.view.resetPhysicalSize);

  final auth = AuthService(
    baseUrl: 'https://tinku.test',
    client: MockClient(
      (_) async => http.Response(
        jsonEncode(payload),
        200,
        headers: {'content-type': 'application/json'},
      ),
    ),
  );
  final user = UserModel(
    id: 'partner-id',
    username: 'Socio Tinku',
    email: 'socio@tinku.test',
    role: role,
    status: UserStatus.active,
    createdAt: DateTime(2026),
  );
  final provider = UserProvider(
    authService: auth,
    userService: UserService(auth),
    pushNotificationService: PushNotificationService(auth),
  )..updateLocally(user);

  await tester.pumpWidget(
    ChangeNotifierProvider<UserProvider>.value(
      value: provider,
      child: MaterialApp(
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: const TextScaler.linear(2)),
          child: child!,
        ),
        home: RoleHomeDashboard(user: user),
      ),
    ),
  );
  await tester.pump(const Duration(milliseconds: 200));
}
