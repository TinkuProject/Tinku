import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tinkuapp/components/drawer_menu.dart';
import 'package:tinkuapp/controllers/shared/notification/notification_controller.dart';
import 'package:tinkuapp/core/session_manager.dart';
import 'package:tinkuapp/models/user_model.dart';
import 'package:tinkuapp/providers/user_provider.dart';
import 'package:tinkuapp/services/auth_service.dart';
import 'package:tinkuapp/services/explore_feed_service.dart';
import 'package:tinkuapp/services/notification_service.dart';
import 'package:tinkuapp/services/push_notification_service.dart';
import 'package:tinkuapp/services/user_service.dart';
import 'package:tinkuapp/views/login.dart';
import 'package:tinkuapp/views/marketplace/marketplace_page.dart';
import 'package:tinkuapp/views/splash_screen.dart';
import 'package:tinkuapp/widgets/common/navigation/main_navigation_shell.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late AuthService auth;
  late UserProvider user;
  late NotificationController notifications;
  final requests = <http.Request>[];

  setUp(() async {
    FlutterSecureStorage.setMockInitialValues({});
    SharedPreferences.setMockInitialValues({});
    SessionManager.clear();
    requests.clear();
    auth = AuthService(
      client: MockClient((request) async {
        requests.add(request);
        expect(request.headers['authorization'], isNull);
        if (request.url.path.endsWith('/marketplace/publications')) {
          return http.Response(
            jsonEncode([
              {
                'id': 5,
                'product_id': 9,
                'business_id': 1,
                'product_name': 'Producto público',
                'business_name': 'Negocio público',
                'published_stock': 5,
                'unit_tinku_price': 10,
                'status': 'active',
              },
            ]),
            200,
          );
        }
        if (request.url.path.endsWith('/explore/feed')) {
          return http.Response(
            jsonEncode({
              'businesses': [
                {
                  'id': 1,
                  'name': 'Negocio público',
                  'business_type': 'business',
                  'status': 'active',
                  'validated': true,
                },
              ],
            }),
            200,
          );
        }
        if (request.url.path.endsWith('/views')) {
          return http.Response('{}', 200);
        }
        return http.Response('[]', 200);
      }),
    );
    user = UserProvider(
      authService: auth,
      userService: UserService(auth),
      pushNotificationService: PushNotificationService(auth),
    );
    await user.loadSession(syncPushToken: false);
    notifications = NotificationController(NotificationService(auth));
  });
  tearDown(() {
    notifications.dispose();
    user.dispose();
    auth.client.close();
    SessionManager.clear();
  });

  Widget app(Widget home, {Map<String, WidgetBuilder> routes = const {}}) =>
      MultiProvider(
        providers: [
          Provider<AuthService>.value(value: auth),
          ChangeNotifierProvider<UserProvider>.value(value: user),
          ChangeNotifierProvider<NotificationController>.value(
            value: notifications,
          ),
        ],
        child: MaterialApp(
          home: home,
          routes: {
            '/home': (_) => const Scaffold(body: Text('Inicio público')),
            '/businesses': (_) =>
                const Scaffold(body: Text('Negocios públicos')),
            '/marketplace': (_) =>
                const Scaffold(body: Text('Catálogo público')),
            '/login': (_) => const Scaffold(body: Text('Acceso a cuenta')),
            ...routes,
          },
        ),
      );

  testWidgets(
    'private tabs appear after login and disappear safely when logging out from activity',
    (tester) async {
      await tester.pumpWidget(
        app(
          const MainNavigationShell(
            initialDestination: MainNavigationDestination.marketplace,
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(
        tester.widget<NavigationBar>(find.byType(NavigationBar)).destinations,
        hasLength(3),
      );
      expect(find.text('Actividad'), findsNothing);
      expect(find.text('Cuenta'), findsNothing);
      user.updateLocally(
        UserModel.fromJson({
          'id': 'test-user',
          'username': 'test',
          'email': 'test@example.test',
          'role': 'user',
          'status': 'active',
          'created_at': '2026-12-04T00:00:00Z',
        }),
      );
      await tester.pumpAndSettle();
      expect(
        tester.widget<NavigationBar>(find.byType(NavigationBar)).destinations,
        hasLength(5),
      );
      await tester.tap(find.byTooltip('Actividad y compras'));
      await tester.pumpAndSettle();
      expect(
        tester.widget<NavigationBar>(find.byType(NavigationBar)).selectedIndex,
        3,
      );
      await user.clear();
      await tester.pumpAndSettle();
      final navigation = tester.widget<NavigationBar>(
        find.byType(NavigationBar),
      );
      expect(navigation.destinations, hasLength(3));
      expect(navigation.selectedIndex, 2);
      expect(find.text('Actividad'), findsNothing);
      expect(find.text('Cuenta'), findsNothing);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
    },
  );

  testWidgets('private guest routes fall back to the public marketplace', (
    tester,
  ) async {
    await tester.pumpWidget(
      app(
        const MainNavigationShell(
          initialDestination: MainNavigationDestination.account,
        ),
      ),
    );
    await tester.pumpAndSettle();
    final navigation = tester.widget<NavigationBar>(find.byType(NavigationBar));
    expect(navigation.destinations, hasLength(3));
    expect(navigation.selectedIndex, 2);
    expect(find.text('Producto público'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'welcome opens the public home without requiring an account or drawer',
    (tester) async {
      await tester.pumpWidget(app(const SplashScreen()));
      await tester.pump(const Duration(seconds: 2));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Comenzar aventura'));
      await tester.pumpAndSettle();
      expect(find.text('Inicio público'), findsOneWidget);
      expect(user.user, isNull);
      expect(SessionManager.isAuthenticated, false);
      expect(requests, isEmpty);
      expect(
        Navigator.of(tester.element(find.text('Inicio público'))).canPop(),
        false,
      );
    },
  );

  testWidgets(
    'guest menu provides home, businesses and marketplace without showing private options',
    (tester) async {
      await tester.pumpWidget(app(const DrawerMenu()));
      await tester.pumpAndSettle();
      expect(find.text('Inicio'), findsOneWidget);
      expect(find.text('Negocios'), findsOneWidget);
      expect(find.text('Marketplace'), findsOneWidget);
      expect(find.text('Saldo Disponible'), findsNothing);
      expect(find.text('Favoritos'), findsNothing);
      await tester.tap(find.text('Negocios'));
      await tester.pump(const Duration(milliseconds: 350));
      await tester.pumpAndSettle();
      expect(find.text('Negocios públicos'), findsOneWidget);
      expect(requests, isEmpty);
    },
  );

  testWidgets('home action clears the previous navigation stack', (
    tester,
  ) async {
    await tester.pumpWidget(
      app(
        Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () => Navigator.pushNamed(context, '/nested'),
              child: const Text('Abrir pantalla'),
            ),
          ),
        ),
        routes: {'/nested': (_) => const DrawerMenu()},
      ),
    );
    await tester.tap(find.text('Abrir pantalla'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Inicio'));
    await tester.pump(const Duration(milliseconds: 350));
    await tester.pumpAndSettle();
    expect(find.text('Inicio público'), findsOneWidget);
    expect(
      Navigator.of(tester.element(find.text('Inicio público'))).canPop(),
      false,
    );
  });

  testWidgets('login has a visible home button and an explicit guest option', (
    tester,
  ) async {
    await tester.pumpWidget(app(const LoginPage()));
    await tester.pumpAndSettle();
    expect(find.byTooltip('Inicio'), findsOneWidget);
    await tester.ensureVisible(find.text('Explorar sin iniciar sesión'));
    await tester.tap(find.text('Explorar sin iniciar sesión'));
    await tester.pumpAndSettle();
    expect(find.text('Inicio público'), findsOneWidget);
    expect(user.user, isNull);
    expect(requests, isEmpty);
  });

  test(
    'business exploration sends no token and preserves the requested filter',
    () async {
      final feed = await ExploreFeedService(auth).getFeed(type: 'business');
      expect(feed.businesses.single.name, 'Negocio público');
      expect(requests.single.url.queryParameters['type'], 'business');
      expect(SessionManager.isAuthenticated, false);
    },
  );

  testWidgets(
    'guest can browse a product and is offered login instead of checkout',
    (tester) async {
      await tester.pumpWidget(app(const MarketplacePage()));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Producto público').first);
      await tester.pumpAndSettle();
      final signIn = find.text('Inicia sesión para comprar');
      await tester.ensureVisible(signIn);
      expect(signIn, findsOneWidget);
      expect(
        find.text('Necesitas una cuenta para comprar y gestionar el retiro.'),
        findsOneWidget,
      );
      expect(requests.where((r) => r.url.path.endsWith('/orders')), isEmpty);
      await tester.tap(signIn);
      await tester.pumpAndSettle();
      expect(find.text('Acceso a cuenta'), findsOneWidget);
      expect(user.user, isNull);
    },
  );
}
