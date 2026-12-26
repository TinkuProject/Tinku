import 'package:flutter/material.dart';

import '../../../ui/themes/colors.dart';

class AppLoader extends StatefulWidget {
  final String message;
  final IconData icon;
  final bool fullscreen;
  final bool compact;
  final double size;
  final Color? color;
  final Widget? child;
  final Future<void> Function()? onRefresh;

  const AppLoader({
    super.key,
    this.message = 'Cargando...',
    this.icon = Icons.hourglass_top,
    this.fullscreen = true,
    this.compact = false,
    this.size = 24,
    this.color,
  }) : child = null,
       onRefresh = null;

  /// Uses Flutter's pull gesture without its separate spinner animation.
  const AppLoader.refreshable({
    super.key,
    required this.child,
    required this.onRefresh,
    this.message = 'Actualizando...',
    this.color,
  }) : icon = Icons.hourglass_top,
       fullscreen = false,
       compact = true,
       size = 28;

  @override
  State<AppLoader> createState() => _AppLoaderState();
}

class _AppLoaderState extends State<AppLoader>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  late final Animation<double> _opacity;
  late final Animation<double> _halo;
  bool _refreshing = false;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 900),
    );
    _opacity = Tween(
      begin: 0.55,
      end: 1.0,
    ).animate(CurvedAnimation(parent: _controller, curve: Curves.easeInOut));
    _halo = Tween(
      begin: 2.0,
      end: 12.0,
    ).animate(CurvedAnimation(parent: _controller, curve: Curves.easeInOut));
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _updateMotion();
  }

  void _updateMotion() {
    if (MediaQuery.disableAnimationsOf(context) ||
        !TickerMode.of(context) ||
        (widget.onRefresh != null && !_refreshing)) {
      _controller.stop();
      _controller.value = 1;
    } else if (!_controller.isAnimating) {
      _controller.repeat(reverse: true);
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Widget _buildAnimatedIcon() {
    final color =
        widget.color ??
        (widget.compact ? IconTheme.of(context).color : null) ??
        AppColors.darkBlue;
    return AnimatedBuilder(
      animation: _controller,
      builder: (_, __) => Opacity(
        opacity: _opacity.value,
        child: Container(
          width: widget.compact ? widget.size : 90,
          height: widget.compact ? widget.size : 90,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: color.withValues(alpha: 0.08),
            boxShadow: [
              BoxShadow(
                color: color.withValues(alpha: 0.2 * (1 - _opacity.value)),
                blurRadius: widget.compact ? _halo.value / 3 : _halo.value,
                spreadRadius: 1,
              ),
            ],
          ),
          child: Icon(
            widget.icon,
            size: widget.compact ? widget.size * 0.78 : 34,
            color: color,
          ),
        ),
      ),
    );
  }

  Widget _buildContent() {
    return Semantics(
      liveRegion: true,
      label: widget.message,
      excludeSemantics: true,
      child: widget.compact
          ? ExcludeSemantics(child: _buildAnimatedIcon())
          : Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                ExcludeSemantics(child: _buildAnimatedIcon()),
                const SizedBox(height: 24),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24),
                  child: Text(
                    widget.message,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 15,
                      color: widget.color ?? AppColors.darkBlue,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                ),
              ],
            ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (widget.onRefresh != null) {
      return Stack(
        children: [
          RefreshIndicator.noSpinner(
            onRefresh: widget.onRefresh!,
            onStatusChange: (status) {
              final active =
                  status == RefreshIndicatorStatus.drag ||
                  status == RefreshIndicatorStatus.armed ||
                  status == RefreshIndicatorStatus.snap ||
                  status == RefreshIndicatorStatus.refresh;
              if (!mounted || active == _refreshing) return;
              setState(() => _refreshing = active);
              _updateMotion();
            },
            child: widget.child!,
          ),
          if (_refreshing)
            Positioned(
              top: 8,
              left: 0,
              right: 0,
              child: IgnorePointer(
                child: Center(
                  child: Material(
                    color: Theme.of(context).colorScheme.surface,
                    elevation: 3,
                    shape: const CircleBorder(),
                    child: Padding(
                      padding: const EdgeInsets.all(10),
                      child: _buildContent(),
                    ),
                  ),
                ),
              ),
            ),
        ],
      );
    }
    if (!widget.fullscreen) {
      return Center(
        widthFactor: widget.compact ? 1 : null,
        heightFactor: widget.compact ? 1 : null,
        child: widget.compact
            ? _buildContent()
            : SingleChildScrollView(
                padding: const EdgeInsets.all(12),
                child: _buildContent(),
              ),
      );
    }

    return SizedBox.expand(
      child: ColoredBox(
        color: Color.alphaBlend(
          Colors.black.withValues(alpha: 0.03),
          Colors.white,
        ),
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(12),
            child: _buildContent(),
          ),
        ),
      ),
    );
  }
}
