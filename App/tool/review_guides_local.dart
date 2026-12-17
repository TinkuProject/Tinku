// Local device review entrypoint. Never use this target for a release.
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:http/io_client.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:overlay_support/overlay_support.dart';
import 'package:provider/provider.dart';
import 'package:path_provider/path_provider.dart';
import 'package:tinkuapp/config/config.dart';
import 'package:tinkuapp/controllers/guides/guide_controller.dart';
import 'package:tinkuapp/controllers/shared/notification/notification_controller.dart';
import 'package:tinkuapp/core/navigation.dart';
import 'package:tinkuapp/models/guide_model.dart';
import 'package:tinkuapp/main.dart' show MyApp;
import 'package:tinkuapp/providers/notification_provider.dart';
import 'package:tinkuapp/providers/user_provider.dart';
import 'package:tinkuapp/services/auth_service.dart';
import 'package:tinkuapp/services/guide_progress_service.dart';
import 'package:tinkuapp/services/network_status_service.dart';
import 'package:tinkuapp/services/notification_service.dart';
import 'package:tinkuapp/services/push_notification_service.dart';
import 'package:tinkuapp/services/user_service.dart';

final _failures = <String>[];
final _records = <Map<String, Object?>>[];

class _ReviewProgressService extends GuideProgressService {
  @override
  String key(String scope, GuideDefinition guide) =>
      'review.${super.key(scope, guide)}';

  @override
  Future<bool> claimWelcome(String scope) async => false;
}

File? _reportFile;
void _report(Map<String, Object?> value) {
  _records.add(value);
  _reportFile?.writeAsStringSync(jsonEncode(_records));
  final log = {...value};
  if (log['message'] case final String message) {
    log['message'] = message.substring(0, message.length.clamp(0, 500));
  }
  if (log['failures'] case final List failures) {
    log['failureCount'] = failures.length;
    log['failures'] = failures
        .take(3)
        .map(
          (e) => e.toString().substring(0, e.toString().length.clamp(0, 200)),
        )
        .toList();
  }
  debugPrint('GUIDE_QA ${jsonEncode(log)}', wrapWidth: 100000);
}

class _ReadOnlyReviewClient extends http.BaseClient {
  final http.Client _client = IOClient();
  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) {
    final path = request.url.path;
    final localApi = request.url.origin == Uri.parse(Config.baseUrl).origin;
    final auth = localApi && path.startsWith('/auth/');
    final view =
        localApi && request.method == 'POST' && path.endsWith('/views');
    if (!['GET', 'HEAD', 'OPTIONS'].contains(request.method) &&
        !auth &&
        !view) {
      _failures.add('Blocked commercial write: ${request.method} $path');
      throw StateError(_failures.last);
    }
    return _client.send(request);
  }

  @override
  void close() {
    _client.close();
    super.close();
  }
}

Future<void> main() =>
    http.runWithClient(_runReview, _ReadOnlyReviewClient.new);

Future<void> _runReview() async {
  WidgetsFlutterBinding.ensureInitialized();
  final uri = Uri.parse(Config.baseUrl);
  if (!kDebugMode ||
      !['localhost', '127.0.0.1', '::1'].contains(uri.host) ||
      uri.port != 3003) {
    throw StateError(
      'This review requires a debug build and a loopback API on port 3003 (use adb reverse).',
    );
  }
  const password = String.fromEnvironment('GUIDE_REVIEW_PASSWORD');
  if (password.isEmpty) {
    throw StateError(
      'Provide GUIDE_REVIEW_PASSWORD in an ignored local defines file.',
    );
  }
  _reportFile = File(
    '${(await getApplicationSupportDirectory()).path}/guide-review.json',
  );
  PlatformDispatcher.instance.onError = (error, stack) {
    _failures.add(error.toString());
    _report({
      'event': 'async-error',
      'message': error.toString(),
      'stack': stack.toString().split('\n').take(6).join('\n'),
    });
    return true;
  };
  await initializeDateFormatting('es');
  // The zone also covers clients created inside BaseService and other modules.
  final auth = AuthService();
  final push = PushNotificationService(auth);
  final user = UserProvider(
    authService: auth,
    userService: UserService(auth),
    pushNotificationService: push,
  );
  await user.loadSession(syncPushToken: false);
  final guides = GuideController(storage: _ReviewProgressService());
  final notifications = NotificationService(auth);
  final network = NetworkStatusService.instance..reportRequestSucceeded();
  final originalError = FlutterError.onError;
  FlutterError.onError = (details) {
    _failures.add(details.exceptionAsString());
    _report({'event': 'flutter-error', 'message': details.exceptionAsString()});
    originalError?.call(details);
  };
  runApp(
    MultiProvider(
      providers: [
        ChangeNotifierProvider.value(value: guides),
        Provider.value(value: auth),
        Provider.value(value: notifications),
        ChangeNotifierProvider.value(value: user),
        ChangeNotifierProvider.value(value: network),
        ChangeNotifierProvider(
          create: (_) => NotificationProvider(notifications, push),
        ),
        ChangeNotifierProvider(
          create: (_) => NotificationController(notifications),
        ),
      ],
      child: const OverlaySupport.global(child: MyApp()),
    ),
  );
  await Future<void>.delayed(const Duration(seconds: 3));
  try {
    const roles = String.fromEnvironment(
      'GUIDE_REVIEW_ROLES',
      defaultValue: 'guest,user,partner,admin,master',
    );
    const guideFilter = String.fromEnvironment('GUIDE_REVIEW_GUIDES');
    final selectedGuides = guideFilter
        .split(',')
        .where((id) => id.isNotEmpty)
        .toSet();
    for (final role in roles.split(',')) {
      guides.pause();
      await user.clear(logoutOnServer: true);
      if (role != 'guest') {
        final session = await auth.login(
          email: '$role@test.com',
          password: password,
          rememberSession: false,
        );
        user.updateLocally(session.profile);
      }
      await guides.setIdentity(user.user?.id, role);
      unawaited(
        navigatorKey.currentState!.pushNamedAndRemoveUntil(
          '/home',
          (_) => false,
        ),
      );
      await Future<void>.delayed(const Duration(milliseconds: 800));
      _report({'event': 'role', 'role': role});
      for (final guide in guides.available) {
        if (selectedGuides.isNotEmpty && !selectedGuides.contains(guide.id)) {
          continue;
        }
        await guides.start(guide, restart: true);
        final expected = guide.stepsFor(role);
        for (var index = 0; index < expected.length; index++) {
          final step = expected[index];
          await Future<void>.delayed(const Duration(milliseconds: 500));
          final key = guides.target(guides.resolvedTargetId ?? '');
          final box = key?.currentContext?.findRenderObject();
          final bounds = box is RenderBox && box.hasSize
              ? box.localToGlobal(Offset.zero) & box.size
              : null;
          final ok =
              guides.active?.id == guide.id &&
              guides.step?.id == step.id &&
              !guides.busy &&
              bounds != null;
          if (!ok) {
            _failures.add(
              '$role/${guide.id}/${step.id}: step is not displayed',
            );
          }
          _report({
            'event': 'step',
            'role': role,
            'guide': guide.id,
            'step': step.id,
            'screen': step.screen,
            'expectedTarget': step.targetId,
            'actualTarget': guides.resolvedTargetId,
            'fallback': guides.fallbackMessage,
            'bounds': bounds == null
                ? null
                : [bounds.left, bounds.top, bounds.width, bounds.height],
            'ok': ok,
          });
          // Leave time for an external device screenshot before advancing.
          await Future<void>.delayed(const Duration(milliseconds: 2500));
          if (index == 1 && guide.id == 'explore') {
            await guides.previous();
            if (guides.step?.id != expected.first.id) {
              _failures.add('$role: previous did not restore the step');
            }
            await guides.next();
            guides.pause();
            await Future<void>.delayed(const Duration(milliseconds: 400));
            await guides.start(guide);
            if (guides.step?.id != step.id) {
              _failures.add('$role: resume did not restore the step');
            }
          }
          await guides.next();
        }
        if (guides.progressFor(guide).status != 'completed') {
          _failures.add('$role/${guide.id}: not completed');
        }
        _report({
          'event': 'completed',
          'role': role,
          'guide': guide.id,
          'status': guides.progressFor(guide).status,
        });
        await Future<void>.delayed(const Duration(milliseconds: 300));
      }
    }
  } catch (error, stack) {
    _failures.add(error.toString());
    _report({
      'event': 'error',
      'message': error.toString(),
      'stack': stack.toString().split('\n').take(5).join('\n'),
    });
  } finally {
    guides.pause();
    await user.clear(logoutOnServer: true);
    unawaited(
      navigatorKey.currentState!.pushNamedAndRemoveUntil('/home', (_) => false),
    );
    _report({'event': 'done', 'failures': _failures});
  }
}
