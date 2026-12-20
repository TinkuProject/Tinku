import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:provider/provider.dart';
import '../../providers/user_provider.dart';
import '../../services/engagement_service.dart';

class EngagementImpression extends StatefulWidget {
  final int businessId;
  final int? boostId;
  final Widget child;
  const EngagementImpression({
    super.key,
    required this.businessId,
    required this.child,
    this.boostId,
  });
  @override
  State<EngagementImpression> createState() => _EngagementImpressionState();
}

class _EngagementImpressionState extends State<EngagementImpression>
    with WidgetsBindingObserver {
  Timer? timer;
  DateTime? visibleSince;
  bool sent = false;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) check();
    });
    timer = Timer.periodic(const Duration(seconds: 1), (_) => check());
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    visibleSince = null;
  }

  @override
  void didUpdateWidget(covariant EngagementImpression oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.businessId != widget.businessId ||
        oldWidget.boostId != widget.boostId) {
      sent = false;
      visibleSince = null;
      timer?.cancel();
      timer = Timer.periodic(const Duration(seconds: 1), (_) => check());
    }
  }

  void check() {
    if (!mounted || sent) return;
    final lifecycle = WidgetsBinding.instance.lifecycleState;
    final render = context.findRenderObject();
    if (ModalRoute.of(context)?.isCurrent != true ||
        (lifecycle != null && lifecycle != AppLifecycleState.resumed) ||
        render is! RenderBox ||
        !render.hasSize) {
      visibleSince = null;
      return;
    }
    final rect = render.localToGlobal(Offset.zero) & render.size;
    var visible = rect.intersect(Offset.zero & MediaQuery.sizeOf(context));
    RenderObject? parent = render.parent;
    while (parent != null) {
      if (parent is RenderAbstractViewport && parent is RenderBox) {
        final viewport = parent as RenderBox;
        visible = visible.intersect(
          viewport.localToGlobal(Offset.zero) & viewport.size,
        );
      }
      parent = parent.parent;
    }
    if (rect.width <= 0 ||
        rect.height <= 0 ||
        visible.isEmpty ||
        visible.width * visible.height < rect.width * rect.height / 2) {
      visibleSince = null;
      return;
    }
    visibleSince ??= DateTime.now();
    if (DateTime.now().difference(visibleSince!).inMilliseconds < 1000) return;
    sent = true;
    timer?.cancel();
    EngagementService(context.read<UserProvider>().authService).record(
      widget.businessId,
      widget.boostId == null ? 'impression' : 'boost_impression',
      boostId: widget.boostId,
    );
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
