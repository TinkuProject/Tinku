import 'dart:async';
import 'package:flutter/material.dart';
import 'package:showcaseview/showcaseview.dart';
import '../../core/navigation.dart';
import '../../models/guide_model.dart';
import '../../services/guide_progress_service.dart';

const guideRoutes = <String, String>{
  'home': '/home',
  'explore': '/search',
  'marketplace': '/marketplace',
  'transport': '/transportRoutes',
  'events': '/allEvents',
  'calendar': '/myCalendar',
  'organizer': '/myEvents',
  'business': '/myBusinesses',
  'sales': '/myMarketplace',
  'sales-orders': '/marketplaceSalesOrders',
  'orders': '/myMarketplaceOrders',
  'warehouses': '/warehouses',
  'wallet': '/walletBalance',
  'account': '/profile',
  'administration': '/profile',
  'notifications': '/notifications',
  'business-form': '/guide/business-form',
  'event-form': '/addEvent',
  'event-detail': '/guide/event',
  'event-manage': '/guide/organizer-event',
  'product-detail': '/guide/product',
  'checkout': '/guide/checkout',
  'warehouse-orders': '/guide/warehouse-orders',
  'admin-businesses': '/adminPendingBusinesses',
};

class GuideController extends ChangeNotifier {
  GuideController({GuideProgressService? storage})
    : storage = storage ?? GuideProgressService() {
    observer = _GuideNavigatorObserver(this);
  }
  final GuideProgressService storage;
  late final NavigatorObserver observer;
  ShowcaseView? view;
  String role = 'guest', scope = 'guest';
  bool ready = false, busy = false, _internalDismiss = false, _disposed = false;
  int _generation = 0;
  GuideDefinition? active;
  List<GuideStep> steps = [];
  int index = 0;
  String? fallbackMessage;
  String? resolvedTargetId;
  final Map<String, Map<GlobalKey, Future<void> Function(GuideStep)>>
  _preparations = {};
  final Map<String, GuideProgress> progress = {};
  final Map<String, Object> exampleCache = {};
  final Map<String, Set<GlobalKey>> _targets = {};
  final Map<GlobalKey, GlobalKey> _showcaseKeys = {};
  final List<Route<dynamic>> _ownedRoutes = [];
  String? _pendingRoute;
  String? _currentRouteName;

  void _recordRoute(Route<dynamic> route) {
    if (_pendingRoute != null && route.settings.name == _pendingRoute) {
      _ownedRoutes.add(route);
      _pendingRoute = null;
    }
  }

  void _restoreNavigation() {
    _pendingRoute = null;
    final routes = _ownedRoutes.reversed.toList();
    _ownedRoutes.clear();
    final navigator = navigatorKey.currentState;
    if (navigator == null || _disposed) return;
    for (final route in routes) {
      if (route.isActive) navigator.removeRoute(route);
    }
  }

  List<GuideDefinition> get available =>
      appGuides.where((g) => g.roles.contains(role)).toList();
  GuideStep? get step => active == null ? null : steps[index];
  GuideProgress progressFor(GuideDefinition guide) =>
      progress[guide.id] ?? const GuideProgress();

  Future<void> setIdentity(String? id, String nextRole) async {
    final nextScope = id == null ? 'guest' : '$id:$nextRole';
    if (ready && nextScope == scope) return;
    pause();
    final generation = ++_generation;
    scope = nextScope;
    role = nextRole;
    ready = false;
    progress.clear();
    exampleCache.clear();
    final loaded = await Future.wait(
      available.map(
        (guide) async =>
            MapEntry(guide.id, await storage.load(nextScope, guide)),
      ),
    );
    if (_disposed || generation != _generation) return;
    progress.addEntries(loaded);
    ready = true;
    notifyListeners();
  }

  void register(String id, GlobalKey key, GlobalKey showcaseKey) {
    (_targets[id] ??= {}).add(key);
    _showcaseKeys[key] = showcaseKey;
  }

  void unregister(String id, GlobalKey key) {
    _targets[id]?.remove(key);
    _showcaseKeys.remove(key);
    if (!_disposed && !busy && step?.targetId == id) {
      final generation = _generation;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!_disposed &&
            !busy &&
            generation == _generation &&
            active != null) {
          unawaited(_showStep());
        }
      });
    }
  }

  void registerPreparation(
    String screen,
    GlobalKey key,
    Future<void> Function(GuideStep) prepare,
  ) {
    (_preparations[screen] ??= {})[key] = prepare;
  }

  void unregisterPreparation(String screen, GlobalKey key) {
    _preparations[screen]?.remove(key);
  }

  GlobalKey? target(String id) {
    for (final key in (_targets[id] ?? <GlobalKey>{}).toList()) {
      final context = key.currentContext;
      if (context == null || !context.mounted) continue;
      final route = ModalRoute.of(context);
      if (route?.isCurrent != true ||
          (route?.animation != null &&
              route!.animation!.status != AnimationStatus.completed)) {
        continue;
      }
      var hidden = false;
      context.visitAncestorElements((element) {
        if (element.widget is Offstage &&
            (element.widget as Offstage).offstage) {
          hidden = true;
        }
        return !hidden;
      });
      final box = context.findRenderObject();
      if (!hidden &&
          box is RenderBox &&
          box.attached &&
          box.hasSize &&
          !box.size.isEmpty) {
        return key;
      }
    }
    return null;
  }

  void _dismiss() {
    _internalDismiss = true;
    view?.dismiss();
    _internalDismiss = false;
  }

  void onDismiss() {
    if (!_internalDismiss) pause();
  }

  void onExternalNavigation() {
    if (!busy && active != null) pause();
  }

  Future<void> start(GuideDefinition guide, {bool restart = false}) async {
    if (!ready || busy || view == null || !guide.roles.contains(role)) return;
    pause();
    exampleCache.clear();
    active = guide;
    steps = guide.stepsFor(role);
    final saved = restart ? null : progressFor(guide).stepId;
    final savedIndex = steps.indexWhere((step) => step.id == saved);
    index = savedIndex < 0 || progressFor(guide).status == 'completed'
        ? 0
        : savedIndex;
    await _showStep();
  }

  void _save(String status) {
    final guide = active;
    if (guide == null) return;
    final entry = GuideProgress(status: status, stepId: steps[index].id);
    progress[guide.id] = entry;
    unawaited(storage.save(scope, guide, entry));
  }

  Future<void> _showStep() async {
    final current = step;
    if (current == null) return;
    busy = true;
    fallbackMessage = null;
    resolvedTargetId = null;
    final generation = ++_generation;
    _dismiss();
    _save('in_progress');
    notifyListeners();
    try {
      if (target('${current.screen}.header') == null &&
          _currentRouteName != guideRoutes[current.screen]) {
        final route = guideRoutes[current.screen];
        if (route == null || navigatorKey.currentState == null) {
          throw StateError('Pantalla no disponible');
        }
        // Push preserves existing forms and navigation underneath the tour.
        _pendingRoute = route;
        unawaited(
          navigatorKey.currentState!
              .pushNamed(route)
              .catchError((Object _) => null),
        );
      }
      // A module can reveal a read-only tab or select an existing map line.
      // Wait for the actual route before asking it to prepare the step.
      for (var attempt = 0; attempt < 80; attempt++) {
        if (target('${current.screen}.header') != null) break;
        await Future<void>.delayed(const Duration(milliseconds: 120));
        if (_disposed || generation != _generation) return;
      }
      for (final entry
          in (_preparations[current.screen] ?? {}).entries.toList()) {
        final context = entry.key.currentContext;
        if (context != null &&
            context.mounted &&
            ModalRoute.of(context)?.isCurrent == true) {
          await entry.value(current);
          if (_disposed || generation != _generation) return;
          break;
        }
      }
      GlobalKey? key;
      for (var attempt = 0; attempt < 80; attempt++) {
        await Future<void>.delayed(const Duration(milliseconds: 120));
        if (_disposed || generation != _generation) return;
        key = target(current.targetId);
        if (key != null || target('${current.screen}.empty') != null) break;
      }
      resolvedTargetId = key == null
          ? '${current.screen}.empty'
          : current.targetId;
      key ??= target('${current.screen}.empty');
      if (key == null) {
        resolvedTargetId = '${current.screen}.header';
        key = target(resolvedTargetId!);
      }
      if (key == null) throw StateError('Pantalla no disponible');
      if (target(current.targetId) == null) {
        fallbackMessage =
            current.unavailableBody ??
            'Esta sección no tiene un ejemplo disponible en este momento, o tu cuenta no tiene acceso. No se ha abierto el control descrito. Puedes continuar con otra explicación o salir y volver cuando haya datos.';
      }
      final context = key.currentContext!;
      if (!context.mounted) return;
      await Scrollable.ensureVisible(
        context,
        duration: const Duration(milliseconds: 180),
        alignment: 0.35,
      );
      if (_disposed || generation != _generation) return;
      busy = false;
      notifyListeners();
      await WidgetsBinding.instance.endOfFrame;
      if (!_disposed &&
          generation == _generation &&
          key.currentContext != null) {
        view?.startShowCase([_showcaseKeys[key] ?? key]);
      }
    } catch (_) {
      if (!_disposed && generation == _generation) {
        pause();
        final context = navigatorKey.currentContext;
        if (context != null && context.mounted) {
          ScaffoldMessenger.maybeOf(context)?.showSnackBar(
            const SnackBar(
              content: Text(
                'Recorrido pausado. Puedes continuarlo desde Recorridos de Tinku.',
              ),
            ),
          );
        }
      }
    }
  }

  Future<void> next() async {
    if (busy || active == null) return;
    if (index == steps.length - 1) {
      _save('completed');
      _generation++;
      _dismiss();
      active = null;
      resolvedTargetId = null;
      _restoreNavigation();
      notifyListeners();
    } else {
      index++;
      await _showStep();
    }
  }

  Future<void> previous() async {
    if (busy || active == null || index == 0) return;
    index--;
    await _showStep();
  }

  void action(String targetId) {
    if (step?.targetId == targetId && step!.interactive) unawaited(next());
  }

  void pause() {
    _generation++;
    _save('in_progress');
    _dismiss();
    active = null;
    resolvedTargetId = null;
    busy = false;
    _restoreNavigation();
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _generation++;
    _dismiss();
    super.dispose();
  }
}

class _GuideNavigatorObserver extends NavigatorObserver {
  _GuideNavigatorObserver(this.controller);
  final GuideController controller;
  final List<Route<dynamic>> _routes = [];
  void _changed() {
    controller._currentRouteName = _routes.lastOrNull?.settings.name;
    WidgetsBinding.instance.addPostFrameCallback(
      (_) => controller.onExternalNavigation(),
    );
  }

  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) {
    _routes.add(route);
    controller._recordRoute(route);
    _changed();
  }

  @override
  void didPop(Route<dynamic> route, Route<dynamic>? previousRoute) {
    _routes.remove(route);
    _changed();
  }

  @override
  void didRemove(Route<dynamic> route, Route<dynamic>? previousRoute) {
    _routes.remove(route);
    _changed();
  }

  @override
  void didReplace({Route<dynamic>? newRoute, Route<dynamic>? oldRoute}) {
    final index = oldRoute == null ? -1 : _routes.indexOf(oldRoute);
    if (index >= 0) _routes.removeAt(index);
    if (newRoute != null) {
      _routes.insert(index < 0 ? _routes.length : index, newRoute);
    }
    _changed();
  }
}
