import '../../widgets/guides/guide_widgets.dart';
import '../../controllers/guides/guide_controller.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../providers/user_provider.dart';
import '../../controllers/explore/explore_controller.dart';

import '../../services/explore_feed_service.dart';
import '../../models/tourism_interest.dart';

import '../../widgets/common/loaders/app_loader.dart';
import '../../widgets/common/navigation/custom_app_bar.dart';
import '../../widgets/common/type_tab_selector.dart';
import '../../widgets/categories/category_chip_selector.dart';
import '../../widgets/map/explore_map.dart';
import '../../widgets/explore/explore_results_section.dart';
import '../../widgets/common/empty/empty_results.dart';
import '../../widgets/inputs/search_bar.dart';

import '../../ui/themes/colors.dart';

import '../business/business_detail.dart';
import '../event/event_detail.dart';
import '../touristPlaces/tourist_place_detail.dart';

class ExplorePage extends StatelessWidget {
  final String? initialType;
  final TourismInterest? initialInterest;
  final bool initialPersonalized;

  const ExplorePage({
    super.key,
    this.initialType,
    this.initialInterest,
    this.initialPersonalized = false,
  });

  @override
  Widget build(BuildContext context) {
    final userProvider = context.watch<UserProvider>();
    final auth = userProvider.authService;

    return ChangeNotifierProvider(
      key: ValueKey(userProvider.user?.id),
      create: (_) {
        final controller = ExploreController(ExploreFeedService(auth));
        controller.personalized =
            initialPersonalized && userProvider.user != null;

        if (initialType != null) {
          controller.selectedType = initialType!;
        }
        if (initialInterest != null) {
          controller.selectedType = 'tourist_place';
          controller.selectedInterest = initialInterest;
        }

        controller.init();

        return controller;
      },
      child: const _ExploreView(),
    );
  }
}

class _ExploreView extends StatefulWidget {
  const _ExploreView();

  @override
  State<_ExploreView> createState() => _ExploreViewState();
}

class _ExploreViewState extends State<_ExploreView> {
  final ScrollController _scrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    _scrollController.addListener(_loadNextPage);
  }

  void _loadNextPage() {
    if (!_scrollController.hasClients) return;
    if (_scrollController.position.extentAfter < 500) {
      context.read<ExploreController>().loadMore();
    }
  }

  @override
  void dispose() {
    _scrollController
      ..removeListener(_loadNextPage)
      ..dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Consumer<ExploreController>(
      builder: (context, controller, _) {
        if (controller.loading) {
          return const Scaffold(
            body: AppLoader(message: "Cargando lugares..."),
          );
        }

        final businesses = controller.businesses;
        final touristPlaces = controller.touristPlaces;
        final events = controller.events;

        final totalResults =
            businesses.length + touristPlaces.length + events.length;

        return Scaffold(
          appBar: const CustomAppBar(guideScreen: 'explore', title: 'Explorar'),
          body: GuideTarget(
            id: 'explore.content',
            child: Column(
              children: [
                /// HEADER
                GuideTarget(
                  id: 'explore.filters',
                  child: _ExploreFilters(controller: controller),
                ),
                if (controller.filtering)
                  const AppLoader(fullscreen: false, compact: true),

                /// 📜 CONTENIDO SCROLLEABLE
                Expanded(
                  child: AppLoader.refreshable(
                    onRefresh: controller.refresh,
                    child: ListView(
                      controller: _scrollController,
                      physics: const AlwaysScrollableScrollPhysics(),
                      children: [
                        /// 🔎 SEARCH
                        GuideTarget(
                          id: 'explore.search',
                          child: _SearchSection(controller: controller),
                        ),
                        if (controller.isTourist)
                          _TourismInterests(controller: controller),
                        if (controller.error != null)
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 16),
                            child: Column(
                              children: [
                                Text(
                                  controller.error!,
                                  style: TextStyle(
                                    color: Theme.of(context).colorScheme.error,
                                  ),
                                ),
                                TextButton(
                                  onPressed: controller.refresh,
                                  child: const Text('Reintentar'),
                                ),
                              ],
                            ),
                          ),

                        /// MAPA
                        GuideTarget(
                          id: 'explore.map',
                          child: ExploreMap(markers: controller.markers),
                        ),

                        const SizedBox(height: 20),

                        /// HEADER RESULTADOS
                        _ResultsHeader(total: controller.totalResults),

                        const SizedBox(height: 10),

                        /// RESULTADOS
                        AnimatedSwitcher(
                          duration: const Duration(milliseconds: 300),
                          child: totalResults == 0
                              ? const EmptyResults()
                              : ExploreResultsSection(
                                  key: ValueKey(totalResults),
                                  businesses: businesses,
                                  touristPlaces: touristPlaces,
                                  events: events,
                                  getBusinessImage: controller.businessImage,
                                  getTouristImage: controller.touristImage,
                                  getEventImage: controller.eventImage,
                                  getCategory: controller.categoryLabel,
                                  getRating: controller.getRating,
                                  getPrice: controller.getPrice,
                                  getTouristTags: (id) =>
                                      controller.touristPlaceTags[id] ?? [],
                                  onTouristTagTap: controller.discoverInterest,
                                  getBusinessStatus: (id) =>
                                      controller.businessOpeningStatus[id],
                                  getTouristStatus: (id) =>
                                      controller.touristOpeningStatus[id],
                                  getPromotions: (id) =>
                                      controller.businessPromotions[id] ?? [],
                                  personalized: controller.personalized,
                                  onBusinessTap: (b) {
                                    Navigator.push(
                                      context,
                                      MaterialPageRoute(
                                        builder: (_) =>
                                            BusinessDetailPage(business: b),
                                      ),
                                    );
                                  },
                                  onTouristTap: (p) {
                                    Navigator.push(
                                      context,
                                      MaterialPageRoute(
                                        builder: (_) =>
                                            TouristPlaceDetail(place: p),
                                      ),
                                    );
                                  },
                                  onEventTap: (e) {
                                    Navigator.push(
                                      context,
                                      MaterialPageRoute(
                                        builder: (_) =>
                                            EventDetailPage(event: e),
                                      ),
                                    );
                                  },
                                ),
                        ),

                        if (controller.loadingMore)
                          const Padding(
                            padding: EdgeInsets.symmetric(vertical: 20),
                            child: Center(
                              child: AppLoader(
                                fullscreen: false,
                                compact: true,
                              ),
                            ),
                          ),

                        const SizedBox(height: 24),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _ExploreFilters extends StatelessWidget {
  final ExploreController controller;

  const _ExploreFilters({required this.controller});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(0, 6, 0, 8),
      decoration: BoxDecoration(
        color: AppColors.surface,
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.05),
            blurRadius: 10,
          ),
        ],
      ),
      child: Column(
        children: [
          /// 🔘 TABS
          TypeTabSelector<String>(
            types: const [
              'Todos',
              'business',
              'tourist_place',
              'event',
              'service',
            ],
            selectedType: controller.selectedType,
            onTypeSelected: controller.updateType,
            getLabel: (type) {
              switch (type) {
                case 'business':
                  return 'Negocios';
                case 'tourist_place':
                  return 'Lugares';
                case 'event':
                  return 'Eventos';
                case 'service':
                  return 'Servicios';
                default:
                  return 'Todos';
              }
            },
          ),

          const SizedBox(height: 8),

          if (controller.isBusiness ||
              controller.isService ||
              controller.isTourist)
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Row(
                children: [
                  FilterChip(
                    label: const Text('Abierto ahora'),
                    selected: controller.openNow,
                    onSelected: (value) =>
                        controller.updateDiscoveryFilters(open: value),
                  ),
                  const SizedBox(width: 8),
                  if (controller.isBusiness || controller.isService) ...[
                    FilterChip(
                      label: const Text('Con promociones'),
                      selected: controller.hasPromotion,
                      onSelected: (value) =>
                          controller.updateDiscoveryFilters(promotions: value),
                    ),
                    const SizedBox(width: 8),
                  ],
                  if (context.watch<UserProvider>().user != null)
                    FilterChip(
                      label: const Text('Por descubrir'),
                      selected: controller.personalized,
                      onSelected: (value) =>
                          controller.updateDiscoveryFilters(forYou: value),
                    ),
                ],
              ),
            ),
          if (controller.personalized)
            const Padding(
              padding: EdgeInsets.symmetric(horizontal: 16, vertical: 6),
              child: Text(
                'Nuevas opciones según tus categorías, favoritos y lugares visitados.',
                style: TextStyle(fontSize: 12),
              ),
            ),

          /// 🏷️ CATEGORÍAS
          if (controller.selectedType != 'Todos')
            CategoryChipSelector(
              categories: controller.categories,
              selectedCategoryId: controller.selectedCategoryId ?? 0,
              onCategorySelected: controller.updateCategory,
            ),
        ],
      ),
    );
  }
}

class _SearchSection extends StatelessWidget {
  final ExploreController controller;

  const _SearchSection({required this.controller});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 6),
      child: SearchBarWidget(
        hintText: controller.isTourist
            ? 'Buscar nombre, interés o #etiqueta'
            : 'Buscar lugares...',
        initialValue: controller.query,
        onChanged: (v) => controller.searchCtrl.text = v,
        onSubmitted: (_) =>
            context.read<GuideController?>()?.action('explore.search'),
      ),
    );
  }
}

class _TourismInterests extends StatelessWidget {
  final ExploreController controller;
  const _TourismInterests({required this.controller});

  @override
  Widget build(BuildContext context) {
    final selected = controller.selectedInterest;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Descubre por intereses',
            style: TextStyle(fontWeight: FontWeight.w600),
          ),
          const Text(
            'Toca una etiqueta para ver lugares que la comparten.',
            style: TextStyle(color: AppColors.textSecondary, fontSize: 12),
          ),
          if (selected != null)
            InputChip(
              label: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 220),
                child: Text(selected.label, overflow: TextOverflow.ellipsis),
              ),
              deleteButtonTooltipMessage: 'Quitar filtro de interés',
              onDeleted: () => controller.updateInterest(null),
            ),
          if (controller.interests.isNotEmpty)
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: controller.interests
                    .map(
                      (tag) => Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: FilterChip(
                          tooltip: '${tag.label}: ${tag.placeCount} lugares',
                          label: ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 260),
                            child: Text(
                              '${tag.label} (${tag.placeCount})',
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                          selected: selected?.id == tag.id,
                          onSelected: (value) =>
                              controller.updateInterest(value ? tag : null),
                        ),
                      ),
                    )
                    .toList(),
              ),
            ),
        ],
      ),
    );
  }
}

class _ResultsHeader extends StatelessWidget {
  final int total;

  const _ResultsHeader({required this.total});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 6),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            decoration: BoxDecoration(
              color: AppColors.darkBlue.withValues(alpha: 0.1),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Text(
              "$total",
              style: const TextStyle(
                fontWeight: FontWeight.bold,
                color: AppColors.darkBlue,
              ),
            ),
          ),
          const SizedBox(width: 10),
          const Text(
            "lugares encontrados",
            style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
          ),
        ],
      ),
    );
  }
}
