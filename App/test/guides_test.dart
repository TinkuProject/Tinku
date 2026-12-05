import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tinkuapp/controllers/guides/guide_controller.dart';
import 'package:tinkuapp/core/navigation.dart';
import 'package:tinkuapp/models/guide_model.dart';
import 'package:tinkuapp/services/guide_progress_service.dart';
import 'package:tinkuapp/widgets/common/navigation/custom_app_bar.dart';
import 'package:tinkuapp/widgets/guides/guide_widgets.dart';

GuideDefinition sampleGuide({
  String target = 'safe-action',
  String screen = 'home',
}) => GuideDefinition({
  'id': 'sample-guide',
  'version': 1,
  'title': 'Guía de prueba',
  'summary': 'Ejemplo',
  'platforms': {
    'app': {
      'roles': ['user'],
      'steps': [
        {
          'id': 'one',
          'screen': 'home',
          'target': 'header',
          'title': 'Primer paso',
          'body': 'Conoce el inicio.',
        },
        {
          'id': 'two',
          'screen': screen,
          'target': target,
          'title': 'Segundo paso',
          'body': 'La guía no ejecuta operaciones.',
        },
      ],
    },
  },
});

Future<void> frames(WidgetTester tester, [int count = 10]) async {
  for (var i = 0; i < count; i++) {
    await tester.pump(const Duration(milliseconds: 120));
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => SharedPreferences.setMockInitialValues({}));

  test('catálogo y adaptador cubren todos los módulos de App por rol', () {
    for (final guide in appGuides) {
      expect(guide.version, greaterThan(0));
      for (final role in guide.roles) {
        final steps = guide.stepsFor(role);
        expect(steps, isNotEmpty);
        expect(steps.map((step) => step.id).toSet().length, steps.length);
        for (final step in steps) {
          expect(
            guideRoutes.containsKey(step.screen),
            isTrue,
            reason: '${guide.id}/${step.screen}',
          );
          if (step.interactive) expect(step.target, 'search');
        }
      }
    }
    expect(
      appGuides.where((g) => g.roles.contains('guest')).map((g) => g.id),
      isNot(contains('wallet')),
    );
  });

  test(
    'progreso separado por cuenta y rol; invitación única incluso con concurrencia',
    () async {
      final storage = GuideProgressService(), guide = sampleGuide();
      await storage.save(
        'one:user',
        guide,
        const GuideProgress(status: 'in_progress', stepId: 'two'),
      );
      expect((await storage.load('one:user', guide)).stepId, 'two');
      for (final scope in ['guest', 'two:user', 'one:admin']) {
        expect((await storage.load(scope, guide)).status, 'not_started');
      }
      final claims = await Future.wait([
        storage.claimWelcome('guest'),
        storage.claimWelcome('guest'),
      ]);
      expect(claims.where((show) => show).length, 1);
      expect(await GuideProgressService().claimWelcome('guest'), isFalse);
      expect((await storage.load('guest', guide)).status, 'not_started');
    },
  );

  test('progreso corrupto no impide abrir las guías', () async {
    final storage = GuideProgressService(), guide = sampleGuide();
    final preferences = await SharedPreferences.getInstance();
    await preferences.setString(storage.key('corrupt', guide), 'broken');
    expect((await storage.load('corrupt', guide)).status, 'not_started');
  });

  testWidgets(
    'salir, continuar y finalizar; el resaltado bloquea las operaciones reales',
    (tester) async {
      final semantics = tester.ensureSemantics();
      final controller = GuideController();
      await controller.setIdentity('demo', 'user');
      var operations = 0;
      await tester.pumpWidget(
        ChangeNotifierProvider.value(
          value: controller,
          child: MaterialApp(
            navigatorKey: navigatorKey,
            navigatorObservers: [controller.observer],
            builder: (_, child) => GuideHost(child: child!),
            home: Scaffold(
              appBar: const CustomAppBar(title: 'Inicio', guideScreen: 'home'),
              body: Center(
                child: GuideTarget(
                  id: 'home.safe-action',
                  child: FilledButton(
                    onPressed: () => operations++,
                    child: const Text('Acción real'),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      final guide = sampleGuide();
      expect(controller.ready, isTrue);
      expect(controller.view, isNotNull);
      expect(controller.target('home.header'), isNotNull);
      unawaited(controller.start(guide));
      await frames(tester);
      expect(
        find.text('Paso 1 de 2'),
        findsOneWidget,
        reason:
            'active=${controller.active?.id}, busy=${controller.busy}, role=${controller.role}, target=${controller.target('home.header')}, index=${controller.index}',
      );
      await tester.tap(find.text('Siguiente'));
      await frames(tester);
      expect(find.text('Paso 2 de 2'), findsOneWidget);
      final accessibleLabels = tester.semantics
          .simulatedAccessibilityTraversal()
          .map((node) => node.label)
          .toList();
      expect(accessibleLabels, containsAll(['Salir', 'Finalizar']));
      expect(accessibleLabels, isNot(contains('Acción real')));
      await tester.tap(find.text('Acción real').last, warnIfMissed: false);
      expect(operations, 0);
      await tester.tap(find.text('Salir'));
      await frames(tester);
      expect(controller.progressFor(guide).status, 'in_progress');
      expect(controller.progressFor(guide).stepId, 'two');
      unawaited(controller.start(guide));
      await frames(tester);
      expect(find.text('Paso 2 de 2'), findsOneWidget);
      await tester.tap(find.text('Finalizar'));
      await frames(tester);
      expect(controller.progressFor(guide).status, 'completed');
      expect(controller.active, isNull);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
      controller.dispose();
      semantics.dispose();
    },
  );

  testWidgets(
    'recupera el resaltado al recargar resultados sin duplicar rutas',
    (tester) async {
      final controller = GuideController();
      await controller.setIdentity('demo', 'user');
      var showTarget = true;
      late StateSetter updateScreen;
      await tester.pumpWidget(
        ChangeNotifierProvider.value(
          value: controller,
          child: MaterialApp(
            navigatorKey: navigatorKey,
            navigatorObservers: [controller.observer],
            builder: (_, child) => GuideHost(child: child!),
            home: StatefulBuilder(
              builder: (_, setState) {
                updateScreen = setState;
                return Scaffold(
                  appBar: const CustomAppBar(
                    title: 'Inicio',
                    guideScreen: 'home',
                  ),
                  body: showTarget
                      ? const GuideTarget(
                          id: 'home.safe-action',
                          child: Text('Resultados'),
                        )
                      : const Center(child: CircularProgressIndicator()),
                );
              },
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      unawaited(controller.start(sampleGuide()));
      await frames(tester);
      await tester.tap(find.text('Siguiente'));
      await frames(tester);
      updateScreen(() => showTarget = false);
      await frames(tester, 3);
      updateScreen(() => showTarget = true);
      await frames(tester);
      expect(controller.active, isNotNull);
      expect(controller.index, 1);
      expect(find.text('Paso 2 de 2'), findsOneWidget);
      expect(navigatorKey.currentState!.canPop(), isFalse);
      expect(tester.takeException(), isNull);
      await tester.tap(find.text('Finalizar'));
      await frames(tester);
      await tester.pumpWidget(const SizedBox.shrink());
      controller.dispose();
    },
  );

  testWidgets('burbujas legibles a 320 px con texto al 200%', (tester) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(320, 800);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    final controller = GuideController();
    final guide = sampleGuide();
    controller.active = guide;
    controller.steps = guide.stepsFor('user');
    await tester.pumpWidget(
      MaterialApp(
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: const TextScaler.linear(2)),
          child: child!,
        ),
        home: Scaffold(
          body: Align(
            alignment: Alignment.topCenter,
            child: GuideTooltip(controller: controller),
          ),
        ),
      ),
    );
    expect(tester.takeException(), isNull);
    expect(find.text('Primer paso'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
    controller.dispose();
  });

  testWidgets(
    'todos los recorridos avanzan por sus pantallas y terminan según el rol',
    (tester) async {
      for (final role in ['guest', 'user', 'partner', 'admin', 'master']) {
        final controller = GuideController();
        await controller.setIdentity(
          role == 'guest' ? null : 'demo-$role',
          role,
        );
        Widget screen(String route) {
          final screens = guideRoutes.entries
              .where((entry) => entry.value == route)
              .map((entry) => entry.key)
              .toSet();
          final ids = <String>{for (final id in screens) '$id.header'};
          for (final guide in controller.available) {
            ids.addAll(
              guide
                  .stepsFor(role)
                  .where((step) => screens.contains(step.screen))
                  .map((step) => step.targetId),
            );
          }
          return Scaffold(
            body: SingleChildScrollView(
              child: Column(
                children: [
                  for (final id in ids)
                    GuideTarget(
                      id: id,
                      child: SizedBox(height: 48, child: Text(id)),
                    ),
                ],
              ),
            ),
          );
        }

        await tester.pumpWidget(
          ChangeNotifierProvider.value(
            value: controller,
            child: MaterialApp(
              navigatorKey: navigatorKey,
              navigatorObservers: [controller.observer],
              builder: (_, child) => GuideHost(child: child!),
              home: screen('/home'),
              routes: {
                for (final route in guideRoutes.values.toSet())
                  route: (_) => screen(route),
              },
            ),
          ),
        );
        await tester.pumpAndSettle();
        for (final guide in controller.available) {
          unawaited(controller.start(guide, restart: true));
          for (final step in guide.stepsFor(role)) {
            await frames(tester, 12);
            expect(
              controller.step?.id,
              step.id,
              reason: '$role/${guide.id}/${step.id}',
            );
            expect(
              find.text(step.title),
              findsOneWidget,
              reason: '$role/${guide.id}/${step.id}',
            );
            final label = controller.index == controller.steps.length - 1
                ? 'Finalizar'
                : 'Siguiente';
            await tester.tap(find.text(label));
          }
          await frames(tester);
          expect(
            controller.progressFor(guide).status,
            'completed',
            reason: '$role/${guide.id}',
          );
          expect(
            navigatorKey.currentState!.canPop(),
            isFalse,
            reason: 'La guía debe retirar sus pantallas al terminar',
          );
          navigatorKey.currentState!.popUntil((route) => route.isFirst);
          await tester.pumpAndSettle();
        }
        expect(tester.takeException(), isNull);
        await tester.pumpWidget(const SizedBox.shrink());
        controller.dispose();
      }
    },
  );
}
