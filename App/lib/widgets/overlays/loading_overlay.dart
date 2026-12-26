import 'package:flutter/material.dart';
import '../common/loaders/app_loader.dart';

/// Compatibility wrapper: the animation lives exclusively in AppLoader.
class LoadingOverlay extends StatelessWidget {
  final String message;
  final IconData icon;

  const LoadingOverlay({
    super.key,
    required this.message,
    this.icon = Icons.hourglass_top,
  });

  @override
  Widget build(BuildContext context) => Stack(
    children: [
      ModalBarrier(
        dismissible: false,
        color: Theme.of(context).colorScheme.surface.withValues(alpha: .85),
      ),
      AppLoader(message: message, icon: icon, fullscreen: false),
    ],
  );
}
