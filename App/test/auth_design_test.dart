import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tinkuapp/config/legal_links.dart';
import 'package:tinkuapp/core/session_manager.dart';
import 'package:tinkuapp/models/auth_response_model.dart';
import 'package:tinkuapp/models/user_model.dart';
import 'package:tinkuapp/providers/notification_provider.dart';
import 'package:tinkuapp/providers/user_provider.dart';
import 'package:tinkuapp/services/auth_service.dart';
import 'package:tinkuapp/services/auth_storage.dart';
import 'package:tinkuapp/services/notification_service.dart';
import 'package:tinkuapp/services/push_notification_service.dart';
import 'package:tinkuapp/services/user_service.dart';
import 'package:tinkuapp/views/auth/email_verification_page.dart';
import 'package:tinkuapp/views/auth/password_recovery_page.dart';
import 'package:tinkuapp/views/login.dart';
import 'package:tinkuapp/views/register.dart';
import 'package:tinkuapp/widgets/auth/auth_design.dart';

final _profile = UserModel.fromJson({
  'id': 'auth-test',
  'username': 'tester',
  'email': 'test@example.test',
  'role': 'user',
  'status': 'active',
  'created_at': '2026-12-04T00:00:00Z',
});
AuthResponse get _session => AuthResponse(
  accessToken: 'access',
  refreshToken: 'refresh',
  profile: _profile,
);

class _Auth extends AuthService {
  _Auth() : super(client: MockClient((_) async => http.Response('[]', 200)));
  int loginCalls = 0, registerCalls = 0, googleCalls = 0;
  bool? remember;
  bool unverified = false;
  String? identifier;
  Completer<AuthResponse>? pending;
  @override
  Future<AuthResponse> login({
    String? email,
    String? username,
    required String password,
    bool rememberSession = true,
  }) async {
    loginCalls++;
    remember = rememberSession;
    identifier = email ?? username;
    if (unverified) throw ApiException(403, 'Email not verified');
    return pending == null ? _session : pending!.future;
  }

  @override
  Future<AuthResponse> loginWithGoogle({
    bool forceAccountSelection = false,
    bool rememberSession = true,
  }) async {
    googleCalls++;
    remember = rememberSession;
    return _session;
  }

  @override
  Future<RegistrationResult> register({
    required String username,
    required String email,
    required String password,
    String? firstName,
    String? lastName,
  }) async {
    registerCalls++;
    return RegistrationResult(
      email: email,
      requiresEmailVerification: true,
      deliverySent: false,
    );
  }
}

class _User extends UserProvider {
  _User(AuthService auth)
    : super(
        authService: auth,
        userService: UserService(auth),
        pushNotificationService: PushNotificationService(auth),
      );
  bool? remember;
  @override
  Future<void> setSession({
    required UserModel user,
    required String accessToken,
    String? refreshToken,
    bool rememberSession = true,
  }) async {
    remember = rememberSession;
    await authService.persistSession(
      accessToken: accessToken,
      refreshToken: refreshToken,
      rememberSession: rememberSession,
    );
    updateLocally(user);
  }
}

class _Notifications extends NotificationProvider {
  _Notifications(AuthService auth)
    : super(NotificationService(auth), PushNotificationService(auth));
  @override
  Future<void> loadUnreadCount() async {
    throw const SocketException('Push temporarily unavailable');
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late _Auth auth;
  late _User user;
  late _Notifications notifications;
  final boundaryKey = GlobalKey();

  setUpAll(() async {
    // Use Flutter's bundled font for real layout metrics and local design previews.
    final configFile = File('.dart_tool/package_config.json').absolute;
    final packages =
        (jsonDecode(await configFile.readAsString()) as Map)['packages']
            as List;
    final flutter = packages.firstWhere((p) => p['name'] == 'flutter') as Map;
    final uri = configFile.uri.resolve(flutter['rootUri'] as String);
    final sdk = Directory.fromUri(uri).parent.parent;
    final loader = FontLoader('Roboto');
    var found = false;
    for (final name in ['Roboto-Regular.ttf', 'Roboto-Bold.ttf']) {
      final file = File('${sdk.path}/bin/cache/artifacts/material_fonts/$name');
      if (await file.exists()) {
        found = true;
        loader.addFont(
          file.readAsBytes().then((bytes) => ByteData.sublistView(bytes)),
        );
      }
    }
    if (found) await loader.load();
    await (FontLoader(
      'MaterialIcons',
    )..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'))).load();
  });
  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
    SharedPreferences.setMockInitialValues({});
    SessionManager.clear();
    auth = _Auth();
    user = _User(auth);
    notifications = _Notifications(auth);
  });
  tearDown(() {
    notifications.dispose();
    user.dispose();
    auth.client.close();
    SessionManager.clear();
  });

  Future<void> pump(
    WidgetTester tester,
    Widget page, {
    Size size = const Size(390, 844),
    double scale = 1,
    double keyboard = 0,
  }) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = size;
    tester.view.viewInsets = FakeViewPadding(bottom: keyboard);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetViewInsets);
    await tester.pumpWidget(
      MultiProvider(
        providers: [
          Provider<AuthService>.value(value: auth),
          ChangeNotifierProvider<UserProvider>.value(value: user),
          ChangeNotifierProvider<NotificationProvider>.value(
            value: notifications,
          ),
        ],
        child: RepaintBoundary(
          key: boundaryKey,
          child: MaterialApp(
            debugShowCheckedModeBanner: false,
            theme: ThemeData(useMaterial3: true, fontFamily: 'Roboto'),
            builder: (context, child) => MediaQuery(
              data: MediaQuery.of(
                context,
              ).copyWith(textScaler: TextScaler.linear(scale)),
              child: child!,
            ),
            home: page,
            routes: {
              '/home': (_) => const Scaffold(body: Text('Inicio público')),
              '/login': (_) => const LoginPage(),
              '/register': (_) => const RegisterPage(),
            },
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Finder field(String label) => find.descendant(
    of: find.byWidgetPredicate((w) => w is AuthField && w.label == label),
    matching: find.byType(TextField),
  );
  Future<void> tap(WidgetTester tester, Finder finder) async {
    await tester.ensureVisible(finder);
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  Future<void> fillRegister(
    WidgetTester tester, {
    String password = 'Password1',
    String repeat = 'Password1',
  }) async {
    await tester.enterText(field('Nombre de usuario'), 'tester');
    await tester.enterText(field('Email'), 'test@example.test');
    await tester.enterText(field('Contraseña'), password);
    await tester.enterText(field('Confirmar contraseña'), repeat);
  }

  Future<void> capture(WidgetTester tester, String name) async {
    await tester.runAsync(() async {
      final boundary =
          boundaryKey.currentContext!.findRenderObject()!
              as RenderRepaintBoundary;
      final image = await boundary.toImage(pixelRatio: 2);
      final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
      final directory = await Directory(
        'build/auth-previews',
      ).create(recursive: true);
      await File(
        '${directory.path}/$name.png',
      ).writeAsBytes(bytes!.buffer.asUint8List());
      image.dispose();
    });
  }

  testWidgets(
    'login and registration render the shared design for visual review',
    (tester) async {
      final previousShadows = debugDisableShadows;
      debugDisableShadows = false;
      try {
        await pump(tester, const LoginPage());
        await tester.pumpAndSettle();
        await capture(tester, 'login');
        expect(find.text('¡Hola de nuevo!'), findsOneWidget);
        await pump(tester, const RegisterPage());
        await tap(tester, find.byType(Checkbox));
        tester
            .state<ScrollableState>(find.byType(Scrollable).first)
            .position
            .jumpTo(0);
        await tester.pumpAndSettle();
        await capture(tester, 'register');
        expect(tester.takeException(), isNull);
      } finally {
        debugDisableShadows = previousShadows;
      }
    },
  );

  testWidgets('login validates inputs and conceals the password by default', (
    tester,
  ) async {
    await pump(tester, const LoginPage());
    expect(tester.widget<TextField>(field('Contraseña')).obscureText, true);
    await tap(tester, find.text('Ingresar'));
    expect(find.text('Ingresa tu email o nombre de usuario'), findsOneWidget);
    expect(find.text('Ingresa tu contraseña'), findsOneWidget);
    expect(auth.loginCalls, 0);
    await tap(tester, find.byTooltip('Mostrar Contraseña'));
    expect(tester.widget<TextField>(field('Contraseña')).obscureText, false);
  });

  testWidgets(
    'temporary login reaches home even if unread notifications fail',
    (tester) async {
      await pump(tester, const LoginPage());
      await tester.enterText(field('Email o usuario'), 'tester');
      await tester.enterText(field('Contraseña'), 'Password1');
      await tap(tester, find.byType(Switch));
      await tap(tester, find.text('Ingresar'));
      expect(auth.identifier, 'tester');
      expect(auth.remember, false);
      expect(user.remember, false);
      expect(find.text('Inicio público'), findsOneWidget);
      expect((await AuthStorage.loadTokens()).values, everyElement(isNull));
    },
  );

  testWidgets(
    'a pending login disables both submit methods to prevent parallel requests',
    (tester) async {
      await pump(tester, const LoginPage());
      await tester.enterText(field('Email o usuario'), 'test@example.test');
      await tester.enterText(field('Contraseña'), 'Password1');
      auth.pending = Completer<AuthResponse>();
      await tester.ensureVisible(find.text('Ingresar'));
      await tester.tap(find.text('Ingresar'));
      await tester.pump();
      expect(auth.loginCalls, 1);
      expect(
        tester
            .widget<AuthGoogleButton>(find.byType(AuthGoogleButton))
            .onPressed,
        isNull,
      );
      expect(
        tester.widget<PopScope>(find.byType(PopScope).first).canPop,
        false,
      );
      auth.pending!.complete(_session);
      await tester.pumpAndSettle();
      expect(find.text('Inicio público'), findsOneWidget);
    },
  );

  testWidgets(
    'unverified login forwards the remember choice to email verification',
    (tester) async {
      auth.unverified = true;
      await pump(tester, const LoginPage());
      await tester.enterText(field('Email o usuario'), 'test@example.test');
      await tester.enterText(field('Contraseña'), 'Password1');
      await tap(tester, find.byType(Switch));
      await tap(tester, find.text('Ingresar'));
      final verify = tester.widget<EmailVerificationPage>(
        find.byType(EmailVerificationPage),
      );
      expect(verify.rememberSession, false);
      expect(verify.email, 'test@example.test');
    },
  );

  testWidgets(
    'password recovery keeps the entered email and guest access remains visible',
    (tester) async {
      await pump(tester, const LoginPage());
      expect(find.text('Explorar sin iniciar sesión'), findsOneWidget);
      await tester.enterText(field('Email o usuario'), 'test@example.test');
      await tap(tester, find.text('Olvidé mi contraseña'));
      expect(
        tester
            .widget<PasswordRecoveryPage>(find.byType(PasswordRecoveryPage))
            .initialEmail,
        'test@example.test',
      );
    },
  );

  testWidgets(
    'registration requires explicit acceptance before either sign-up action',
    (tester) async {
      await pump(tester, const RegisterPage());
      expect(
        tester
            .widget<AuthPrimaryButton>(find.byType(AuthPrimaryButton))
            .onPressed,
        isNull,
      );
      expect(
        tester
            .widget<AuthGoogleButton>(find.byType(AuthGoogleButton))
            .onPressed,
        isNull,
      );
      expect(auth.registerCalls, 0);
      expect(auth.googleCalls, 0);
      expect(LegalLinks.privacy, LegalLinks.terms);
      await tap(tester, find.byType(Checkbox));
      expect(
        tester
            .widget<AuthPrimaryButton>(find.byType(AuthPrimaryButton))
            .onPressed,
        isNotNull,
      );
    },
  );

  testWidgets(
    'registration retains password rules and confirmation validation',
    (tester) async {
      await pump(tester, const RegisterPage());
      await fillRegister(tester, password: 'short', repeat: 'different');
      await tap(tester, find.byType(Checkbox));
      await tap(tester, find.byType(AuthPrimaryButton));
      expect(find.text('Debe tener al menos 8 caracteres'), findsOneWidget);
      expect(find.text('Las contraseñas no coinciden'), findsOneWidget);
      expect(auth.registerCalls, 0);
    },
  );

  testWidgets(
    'valid registration opens email verification and does not authenticate early',
    (tester) async {
      await pump(tester, const RegisterPage());
      await fillRegister(tester);
      await tap(tester, find.byType(Checkbox));
      await tap(tester, find.byType(AuthPrimaryButton));
      expect(auth.registerCalls, 1);
      expect(find.byType(EmailVerificationPage), findsOneWidget);
      expect(user.user, isNull);
    },
  );

  testWidgets(
    'Google sign-up uses the existing provider flow after accepting the terms',
    (tester) async {
      await pump(tester, const RegisterPage());
      await tap(tester, find.byType(Checkbox));
      await tap(tester, find.byType(AuthGoogleButton));
      expect(auth.googleCalls, 1);
      expect(user.user?.id, _profile.id);
      expect(find.text('Inicio público'), findsOneWidget);
    },
  );

  for (final page in [const LoginPage(), const RegisterPage()]) {
    testWidgets(
      '${page.runtimeType} supports 320px, large text and the on-screen keyboard',
      (tester) async {
        await pump(
          tester,
          page,
          size: const Size(320, 640),
          scale: 2,
          keyboard: 220,
        );
        final target = page is LoginPage
            ? find.text('Explorar sin iniciar sesión')
            : find.text('Iniciar sesión');
        await tester.ensureVisible(target);
        await tester.pumpAndSettle();
        expect(target, findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );
  }
}
