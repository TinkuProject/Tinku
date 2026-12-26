import 'package:flutter/material.dart';
import '../../../ui/themes/colors.dart';
import 'loaders/app_loader.dart';

class AnimatedRefreshIcon extends StatefulWidget {
  final Future<void> Function() onTap;
  final IconData icon;
  final double size;
  final Color? color;
  final String tooltip;

  const AnimatedRefreshIcon({
    super.key,
    required this.onTap,
    this.icon = Icons.refresh,
    this.size = 22,
    this.color,
    this.tooltip = 'Actualizar',
  });

  @override
  State<AnimatedRefreshIcon> createState() => _AnimatedRefreshIconState();
}

class _AnimatedRefreshIconState extends State<AnimatedRefreshIcon> {
  bool _busy = false;

  Future<void> _refresh() async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await widget.onTap();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => IconButton(
    tooltip: widget.tooltip,
    onPressed: _busy ? null : _refresh,
    icon: _busy
        ? AppLoader(
            fullscreen: false,
            compact: true,
            size: widget.size,
            color: widget.color,
            message: widget.tooltip,
          )
        : Icon(
            widget.icon,
            size: widget.size,
            color: widget.color ?? AppColors.textSecondary,
          ),
  );
}
