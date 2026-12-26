import 'package:tinkuapp/widgets/common/loaders/app_loader.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/enums.dart';
import '../../controllers/guides/guide_controller.dart';
import '../../models/event_model.dart';
import '../../providers/user_provider.dart';
import '../../services/event_service.dart';
import '../../services/business_service.dart';
import '../../widgets/common/empty/app_empty.dart';
import '../../widgets/common/navigation/custom_app_bar.dart';
import '../../widgets/guides/guide_widgets.dart';
import '../event/event_detail.dart';

/// Resolves an existing event through the normal API; never creates a sample.
class GuideEventExample extends StatefulWidget {
  const GuideEventExample({super.key, this.organizer = false});
  final bool organizer;
  @override
  State<GuideEventExample> createState() => _GuideEventExampleState();
}

class _GuideEventExampleState extends State<GuideEventExample> {
  late final Future<EventModel?> _event = _load();
  String get screen => widget.organizer ? 'event-manage' : 'event-detail';

  Future<EventModel?> _load() async {
    final guides = context.read<GuideController?>();
    final scope = guides?.scope;
    final cached = guides?.exampleCache[screen];
    if (cached is EventModel) return cached;
    final user = context.read<UserProvider>();
    final service = EventService(user.authService);
    final events = widget.organizer
        ? await service.getMine()
        : (await service.getPage(limit: 100)).items;
    final candidates = events
        .where(
          (event) =>
              widget.organizer ||
              (event.status == EventStatus.active &&
                  event.endDate.isAfter(DateTime.now())),
        )
        .toList();
    candidates.sort((a, b) {
      if (widget.organizer) {
        final aCurrent =
            a.status == EventStatus.active && a.endDate.isAfter(DateTime.now());
        final bCurrent =
            b.status == EventStatus.active && b.endDate.isAfter(DateTime.now());
        if (aCurrent != bCurrent) return aCurrent ? -1 : 1;
      }
      final aOwn = a.creatorId == user.user?.id;
      final bOwn = b.creatorId == user.user?.id;
      if (!widget.organizer && aOwn != bOwn) return aOwn ? 1 : -1;
      return a.startDate.compareTo(b.startDate);
    });
    var event = candidates.firstOrNull;
    if (!widget.organizer && user.user != null) {
      final businesses = BusinessService(user.authService);
      for (final candidate in candidates.take(20)) {
        if (candidate.creatorId == user.user!.id) continue;
        if (candidate.businessId != null) {
          final business = await businesses.getById(candidate.businessId!);
          if (business?.ownerId == user.user!.id) continue;
        }
        event = candidate;
        break;
      }
    }
    if (event != null && guides?.scope == scope && guides?.active != null) {
      guides!.exampleCache[screen] = event;
    }
    return event;
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<EventModel?>(
    future: _event,
    builder: (context, snapshot) {
      final event = snapshot.data;
      if (event != null) {
        return EventDetailPage(
          event: event,
          guideScreen: screen,
          initialTab: widget.organizer ? 3 : 0,
        );
      }
      return Scaffold(
        appBar: CustomAppBar(
          title: widget.organizer
              ? 'Asistentes del evento'
              : 'Detalle de evento',
          guideScreen: screen,
        ),
        body: snapshot.connectionState != ConnectionState.done
            ? const Center(child: AppLoader(fullscreen: false, compact: true))
            : GuideTarget(
                id: '$screen.empty',
                child: AppEmptyState(
                  icon: snapshot.hasError
                      ? Icons.error_outline
                      : Icons.event_busy,
                  title: snapshot.hasError
                      ? 'No se pudo consultar el evento'
                      : 'No hay un evento disponible para este ejemplo',
                  subtitle:
                      'Vuelve al listado para consultar tus datos o intenta el recorrido más tarde.',
                ),
              ),
      );
    },
  );
}
