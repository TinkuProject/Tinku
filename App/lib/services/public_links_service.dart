import 'dart:async';
import 'package:app_links/app_links.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import '../core/navigation.dart';
import '../models/public_entity_link.dart';
import '../providers/user_provider.dart';
import '../views/shared/public_link_page.dart';

class PublicLinksService extends ChangeNotifier {
  PublicLinksService._();
  static final instance = PublicLinksService._();
  late final NavigatorObserver observer = _PublicLinksObserver(this);
  StreamSubscription<Uri>? _subscription;
  UserProvider? _session;
  PublicEntityLink? _pending;
  bool _ready = false;
  String? _lastUri;
  DateTime? _lastReceived;

  bool get hasPending => _pending != null;

  void start(UserProvider session) {
    if (_subscription != null || kIsWeb) return;
    _session = session..addListener(_flush);
    _subscription = AppLinks().uriLinkStream.listen(
      (uri) {
        final link = PublicEntityLink.parse(uri);
        if (link == null) return;
        final now = DateTime.now();
        if (_lastUri == link.uri.toString() &&
            _lastReceived != null &&
            now.difference(_lastReceived!).inSeconds < 2) {
          return;
        }
        _lastUri = link.uri.toString();
        _lastReceived = now;
        _pending = link;
        notifyListeners();
        _flush();
      },
      onError: (Object _) {
        // An invalid external intent must never interrupt normal navigation.
      },
    );
  }

  void markNavigationReady() {
    _ready = true;
    _flush();
  }

  void _flush() {
    if (!_ready || _pending == null || (_session?.isLoading ?? true)) {
      return;
    }
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final navigator = navigatorKey.currentState;
      if (!_ready ||
          _pending == null ||
          navigator == null ||
          (_session?.isLoading ?? true)) {
        return;
      }
      final link = _pending!;
      _pending = null;
      notifyListeners();
      navigator.push(
        MaterialPageRoute<void>(
          settings: RouteSettings(name: '/public/${link.type}/${link.id}'),
          builder: (_) => PublicLinkPage(link: link),
        ),
      );
    });
    WidgetsBinding.instance.ensureVisualUpdate();
  }

  @override
  void dispose() {
    _subscription?.cancel();
    _session?.removeListener(_flush);
    super.dispose();
  }
}

class _PublicLinksObserver extends NavigatorObserver {
  final PublicLinksService service;
  _PublicLinksObserver(this.service);

  void _navigationChanged(Route<dynamic>? route) {
    if (route?.settings.name == '/') {
      service._ready = false;
    } else if (route?.settings.name != null) {
      service.markNavigationReady();
    }
  }

  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) =>
      _navigationChanged(route);

  @override
  void didReplace({Route<dynamic>? newRoute, Route<dynamic>? oldRoute}) =>
      _navigationChanged(newRoute);

  @override
  void didPop(Route<dynamic> route, Route<dynamic>? previousRoute) =>
      _navigationChanged(previousRoute);
}
