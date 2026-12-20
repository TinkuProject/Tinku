import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';

import '../../controllers/shared/transport/entity_transport_controller.dart';
import '../../ui/themes/colors.dart';
import '../../utils/transport/transport_line_color_manager.dart';
import '../common/empty/app_empty.dart';
import 'transport_chip_selector.dart';
import '../../core/enums.dart';
import '../../helpers/transport_helper.dart';

class TransportSection extends StatelessWidget {
  final double latitude;
  final double longitude;
  final String placeName;
  final EntityTransportController controller;
  final bool embedded;

  const TransportSection({
    super.key,
    required this.latitude,
    required this.longitude,
    required this.placeName,
    required this.controller,
    this.embedded = false,
  });

  @override
  Widget build(BuildContext context) {
    final allLines = controller.transportLines;
    final entityLines = controller.entityTransportLines;
    final selectedLines = controller.selectedTransportLines;
    final polylines = controller.polylines;
    final directionMarkers = <Marker>{};
    final directionLabels = <Widget>[];
    for (final id in selectedLines) {
      final routes = controller.routesByLine[id];
      if (routes == null) continue;
      final groups = TransportHelper.splitAndSort(routes);
      for (final entry in groups.entries) {
        if (entry.value.length < 2) continue;
        final label = entry.key == RouteDirection.outbound ? 'Ida' : 'Vuelta';
        final base = TransportLineColorManager.getBaseColor(int.parse(id));
        final color = entry.key == RouteDirection.outbound
            ? base
            : base.withValues(alpha: 0.5);
        directionLabels.add(
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(Icons.arrow_right_alt, color: color),
              Flexible(
                child: Text(
                  '${allLines[id] ?? id} · $label',
                  style: const TextStyle(fontSize: 12),
                ),
              ),
            ],
          ),
        );
        for (final endpoint in [entry.value.first, entry.value.last]) {
          final isStart = endpoint == entry.value.first;
          directionMarkers.add(
            Marker(
              markerId: MarkerId(
                'line-$id-${entry.key.name}-${isStart ? 'start' : 'end'}',
              ),
              position: LatLng(endpoint.latitude, endpoint.longitude),
              icon: BitmapDescriptor.defaultMarkerWithHue(
                HSVColor.fromColor(base).hue,
              ),
              alpha: entry.key == RouteDirection.outbound ? 1 : 0.6,
              infoWindow: InfoWindow(
                title: '${allLines[id] ?? id} · $label',
                snippet: isStart
                    ? 'Inicio del sentido de viaje'
                    : 'Final del sentido de viaje',
              ),
            ),
          );
        }
      }
    }

    final visibleLines = Map<String, String>.fromEntries(
      entityLines
          .where((id) => allLines.containsKey(id))
          .map((id) => MapEntry(id, allLines[id]!)),
    );

    final content = <Widget>[
      if (controller.routesError != null)
        Text(
          controller.routesError!,
          style: TextStyle(color: Theme.of(context).colorScheme.error),
        ),
      if (visibleLines.isEmpty)
        const AppEmptyState(
          icon: Icons.directions_bus_filled_outlined,
          title: 'Sin líneas cercanas',
          subtitle:
              'Aún no encontramos recorridos de transporte asociados a este lugar.',
          iconColor: AppColors.darkBlue,
        )
      else
        TransportChipSelector(
          transportLines: visibleLines,
          selectedLines: selectedLines.where(visibleLines.containsKey).toList(),
          controller: controller,
          lineColor: (lineId) =>
              TransportLineColorManager.getBaseColor(int.parse(lineId)),
        ),

      const SizedBox(height: 12),

      if (visibleLines.isNotEmpty)
        const Text(
          'Cada línea conserva su color. Ida: trazo intenso. Vuelta: trazo tenue. Los recorridos no indican vehículos en tiempo real.',
          style: TextStyle(fontSize: 13, color: Colors.black54, height: 1.35),
        ),

      if (visibleLines.isNotEmpty) const SizedBox(height: 12),
      if (directionLabels.isNotEmpty)
        Wrap(spacing: 12, runSpacing: 6, children: directionLabels),

      SizedBox(
        height: 300,
        child: ClipRRect(
          borderRadius: BorderRadius.circular(12),
          child: GoogleMap(
            initialCameraPosition: CameraPosition(
              target: LatLng(latitude, longitude),
              zoom: 13,
            ),
            markers: {
              ...directionMarkers,
              Marker(
                markerId: const MarkerId("place"),
                position: LatLng(latitude, longitude),
                infoWindow: InfoWindow(title: placeName),
              ),
            },
            polylines: polylines,
            zoomControlsEnabled: false,
            myLocationButtonEnabled: false,
            scrollGesturesEnabled: true,
            zoomGesturesEnabled: true,
            rotateGesturesEnabled: true,
            tiltGesturesEnabled: true,
            gestureRecognizers: {
              Factory<OneSequenceGestureRecognizer>(
                () => EagerGestureRecognizer(),
              ),
            },
          ),
        ),
      ),
    ];
    return embedded
        ? Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: content,
          )
        : ListView(padding: const EdgeInsets.all(16), children: content);
  }
}
