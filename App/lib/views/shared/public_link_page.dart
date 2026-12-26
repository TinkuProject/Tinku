import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../config/config.dart';
import '../../models/public_entity_link.dart';
import '../../models/business_model.dart';
import '../../models/event_model.dart';
import '../../models/tourist_place_model.dart';
import '../../models/marketplace_model.dart';
import '../../providers/user_provider.dart';
import '../../widgets/common/loaders/app_loader.dart';
import '../business/business_detail.dart';
import '../event/event_detail.dart';
import '../touristPlaces/tourist_place_detail.dart';
import '../marketplace/marketplace_page.dart';

/// Resolves the public projection before reusing the normal detail screens.
class PublicLinkPage extends StatefulWidget {
  final PublicEntityLink link;
  const PublicLinkPage({super.key, required this.link});

  @override
  State<PublicLinkPage> createState() => _PublicLinkPageState();
}

class _PublicLinkPageState extends State<PublicLinkPage> {
  late Future<Map<String, dynamic>?> _request;

  @override
  void initState() {
    super.initState();
    _request = _load();
  }

  Future<Map<String, dynamic>?> _load() async {
    final client = context.read<UserProvider>().authService.client;
    final response = await client.get(
      Uri.parse(
        '${Config.baseUrl}/public-links/${widget.link.type}/${widget.link.id}',
      ),
    );
    if (response.statusCode == 404) return null;
    if (response.statusCode != 200) throw StateError('Unavailable');
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    return Map<String, dynamic>.from(body['data'] as Map);
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>?>(
    future: _request,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return Scaffold(
          appBar: AppBar(title: const Text('Tinku')),
          body: const AppLoader(message: 'Abriendo ficha...'),
        );
      }
      final data = snapshot.data;
      if (snapshot.hasError || data == null) {
        return Scaffold(
          appBar: AppBar(title: const Text('Tinku')),
          body: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.link_off, size: 48),
                  const SizedBox(height: 16),
                  Text(
                    snapshot.hasError
                        ? 'No se pudo abrir la ficha. Revisá tu conexión.'
                        : 'Esta ficha ya no está disponible públicamente.',
                    textAlign: TextAlign.center,
                  ),
                  if (snapshot.hasError)
                    TextButton(
                      onPressed: () => setState(() {
                        _request = _load();
                      }),
                      child: const Text('Reintentar'),
                    ),
                  TextButton(
                    onPressed: () => Navigator.pop(context),
                    child: const Text('Volver'),
                  ),
                ],
              ),
            ),
          ),
        );
      }
      return switch (widget.link.type) {
        'business' => BusinessDetailPage(
          business: BusinessModel.fromJson(data),
        ),
        'event' => EventDetailPage(event: EventModel.fromJson(data)),
        'place' => TouristPlaceDetail(place: TouristPlaceModel.fromJson(data)),
        'product' => MarketplacePublicationDetailPage(
          item: MarketplacePublicationModel.fromJson(data),
        ),
        _ => const SizedBox.shrink(),
      };
    },
  );
}
