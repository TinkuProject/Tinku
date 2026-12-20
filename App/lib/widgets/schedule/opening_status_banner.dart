import 'dart:async';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../models/opening_status.dart';
import '../../providers/user_provider.dart';
import '../../services/explore_feed_service.dart';

class OpeningStatusBanner extends StatefulWidget {
  final String entityType;
  final int entityId;
  const OpeningStatusBanner({
    super.key,
    required this.entityType,
    required this.entityId,
  });
  @override
  State<OpeningStatusBanner> createState() => _OpeningStatusBannerState();
}

class _OpeningStatusBannerState extends State<OpeningStatusBanner> {
  OpeningStatus? status;
  bool failed = false;
  Timer? timer;
  @override
  void initState() {
    super.initState();
    load();
    timer = Timer.periodic(const Duration(minutes: 1), (_) => load());
  }

  Future<void> load() async {
    try {
      final result = await ExploreFeedService(
        context.read<UserProvider>().authService,
      ).openingStatus(widget.entityType, widget.entityId);
      if (mounted) {
        setState(() {
          status = result;
          failed = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => failed = true);
    }
  }

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ListTile(
    contentPadding: EdgeInsets.zero,
    leading: const Icon(Icons.schedule),
    title: Text(
      failed
          ? 'No se pudo consultar el horario actual'
          : status?.label ?? 'Consultando horario…',
    ),
    subtitle: const Text('Hora de Bolivia · según el horario registrado'),
    trailing: failed
        ? IconButton(
            onPressed: load,
            tooltip: 'Reintentar',
            icon: const Icon(Icons.refresh),
          )
        : null,
  );
}
