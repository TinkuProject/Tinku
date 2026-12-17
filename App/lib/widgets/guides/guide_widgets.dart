import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:showcaseview/showcaseview.dart';
import '../../controllers/guides/guide_controller.dart';
import '../../providers/user_provider.dart';
import '../../ui/themes/colors.dart';
import '../../models/guide_model.dart';

/// Only prepares presentation state; callbacks must not save or charge.
class GuidePreparation extends StatefulWidget {
  const GuidePreparation({
    super.key,
    required this.screen,
    required this.prepare,
    required this.child,
  });
  final String screen;
  final Future<void> Function(GuideStep) prepare;
  final Widget child;
  @override
  State<GuidePreparation> createState() => _GuidePreparationState();
}

class _GuidePreparationState extends State<GuidePreparation> {
  final GlobalKey _key = GlobalKey();
  GuideController? _controller;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final next = context.read<GuideController?>();
    if (_controller != next) {
      _controller?.unregisterPreparation(widget.screen, _key);
      _controller = next;
      next?.registerPreparation(
        widget.screen,
        _key,
        (step) => widget.prepare(step),
      );
    }
  }

  @override
  void dispose() {
    _controller?.unregisterPreparation(widget.screen, _key);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      KeyedSubtree(key: _key, child: widget.child);
}

class GuideHost extends StatefulWidget {
  const GuideHost({super.key, required this.child});
  final Widget child;
  @override
  State<GuideHost> createState() => _GuideHostState();
}

class _GuideHostState extends State<GuideHost> {
  GuideController? controller;
  String? _identity;
  @override
  void initState() {
    super.initState();
    controller = context.read<GuideController?>();
    if (controller != null) {
      controller!.view = ShowcaseView.register(
        scope: 'tinku-guides',
        disableBarrierInteraction: true,
        disableMovingAnimation: true,
        disableScaleAnimation: true,
        semanticEnable: true,
        onDismiss: (_) => controller?.onDismiss(),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<UserProvider?>();
    if (provider != null && !provider.isLoading) {
      final user = provider.user;
      final identity = '${user?.id}:${user?.role.name ?? 'guest'}';
      if (_identity != identity) {
        _identity = identity;
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) {
            unawaited(
              controller?.setIdentity(user?.id, user?.role.name ?? 'guest'),
            );
          }
        });
      }
    }
    return widget.child;
  }

  @override
  void dispose() {
    controller?.view?.unregister();
    controller?.view = null;
    super.dispose();
  }
}

class GuideTarget extends StatefulWidget {
  const GuideTarget({
    super.key,
    required this.id,
    required this.child,
    this.available = true,
  });
  final String id;
  final Widget child;
  final bool available;
  @override
  State<GuideTarget> createState() => _GuideTargetState();
}

class _GuideTargetState extends State<GuideTarget> {
  final GlobalKey _target = GlobalKey();
  final GlobalKey _showcase = GlobalKey();
  GuideController? _controller;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final next = context.read<GuideController?>();
    if (next != _controller) {
      _controller?.unregister(widget.id, _target);
      _controller = next;
      next?.register(widget.id, _target, _showcase);
    }
  }

  @override
  void didUpdateWidget(covariant GuideTarget oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.id != widget.id) {
      _controller?.unregister(oldWidget.id, _target);
      _controller?.register(widget.id, _target, _showcase);
    }
    if (oldWidget.available && !widget.available) {
      _controller?.unregister(widget.id, _target);
      _controller?.register(widget.id, _target, _showcase);
    }
  }

  @override
  void dispose() {
    _controller?.unregister(widget.id, _target);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final controller = _controller;
    if (controller?.view == null || !widget.available) return widget.child;
    return KeyedSubtree(
      key: _target,
      child: AnimatedBuilder(
        animation: controller!,
        builder: (context, _) => Showcase.withWidget(
          key: _showcase,
          scope: 'tinku-guides',
          container: GuideTooltip(controller: controller),
          targetPadding: const EdgeInsets.all(4),
          targetBorderRadius: BorderRadius.circular(12),
          disableDefaultTargetGestures:
              controller.step?.targetId == widget.id &&
              controller.step!.interactive,
          onTargetClick: () {},
          disposeOnTap: false,
          child: widget.child,
        ),
      ),
    );
  }
}

class GuideTooltip extends StatelessWidget {
  const GuideTooltip({super.key, required this.controller});
  final GuideController controller;
  @override
  Widget build(BuildContext context) {
    final step = controller.step;
    final size = MediaQuery.sizeOf(context);
    return BlockSemantics(
      blocking: step?.interactive != true,
      child: Semantics(
        container: true,
        explicitChildNodes: true,
        scopesRoute: true,
        namesRoute: true,
        label: 'Recorrido de Tinku',
        child: Material(
          color: AppColors.pureWhite,
          textStyle: Theme.of(context).textTheme.bodyMedium!.copyWith(
            color: AppColors.textPrimary,
            height: 1.5,
          ),
          borderRadius: BorderRadius.circular(18),
          elevation: 8,
          child: SizedBox(
            width: math.min(350, size.width - 32),
            child: ConstrainedBox(
              constraints: BoxConstraints(maxHeight: size.height * .55),
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Flexible(
                      child: SingleChildScrollView(
                        child: Semantics(
                          liveRegion: true,
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Paso ${controller.index + 1} de ${controller.steps.length}',
                                style: const TextStyle(
                                  color: AppColors.darkBlue,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              const SizedBox(height: 8),
                              Text(
                                step?.title ?? '',
                                style: const TextStyle(
                                  color: AppColors.textPrimary,
                                  fontSize: 19,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                              const SizedBox(height: 8),
                              Text(
                                controller.fallbackMessage ?? step?.body ?? '',
                                style: const TextStyle(
                                  color: AppColors.textPrimary,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        TextButton(
                          onPressed: controller.pause,
                          child: const Text('Salir'),
                        ),
                        if (controller.index > 0)
                          OutlinedButton(
                            onPressed: () {
                              FocusManager.instance.primaryFocus?.unfocus();
                              unawaited(controller.previous());
                            },
                            child: const Text('Anterior'),
                          ),
                        FilledButton(
                          onPressed: () {
                            FocusManager.instance.primaryFocus?.unfocus();
                            unawaited(controller.next());
                          },
                          child: Text(
                            controller.index == controller.steps.length - 1
                                ? 'Finalizar'
                                : 'Siguiente',
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class GuideHelpButton extends StatelessWidget {
  const GuideHelpButton({super.key, required this.screen});
  final String screen;
  @override
  Widget build(BuildContext context) => GuideTarget(
    id: '$screen.guide-help',
    child: IconButton(
      tooltip: 'Ver guía',
      onPressed: () =>
          Navigator.of(context).pushNamed('/guides', arguments: screen),
      icon: const Icon(Icons.help_outline, color: AppColors.darkBlue),
    ),
  );
}

class GuideWelcomeCard extends StatefulWidget {
  const GuideWelcomeCard({super.key});
  @override
  State<GuideWelcomeCard> createState() => _GuideWelcomeCardState();
}

class _GuideWelcomeCardState extends State<GuideWelcomeCard> {
  String? _scope;
  bool _visible = false;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final controller = context.watch<GuideController?>();
    if (controller == null || !controller.ready || controller.scope == _scope) {
      return;
    }
    _scope = controller.scope;
    final claimedScope = _scope;
    _visible = false;
    unawaited(
      controller.storage.claimWelcome(controller.scope).then((show) {
        if (mounted && _scope == claimedScope) setState(() => _visible = show);
      }),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (!_visible) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Card(
        color: AppColors.surfaceSoft,
        child: DefaultTextStyle.merge(
          style: const TextStyle(color: AppColors.textPrimary, height: 1.5),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Conoce Tinku a tu ritmo',
                  style: TextStyle(
                    color: AppColors.textPrimary,
                    fontSize: 18,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 6),
                const Text(
                  'Un recorrido breve para comenzar. Después puedes elegir guías por módulo desde el menú.',
                ),
                Wrap(
                  spacing: 8,
                  children: [
                    FilledButton(
                      onPressed: () {
                        if (!_visible) return;
                        setState(() => _visible = false);
                        final controller = context.read<GuideController>();
                        unawaited(
                          controller.start(
                            controller.available.firstWhere(
                              (g) => g.id == 'first-steps',
                            ),
                          ),
                        );
                      },
                      child: const Text('Comenzar'),
                    ),
                    TextButton(
                      onPressed: () => setState(() => _visible = false),
                      child: const Text('Ahora no'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
