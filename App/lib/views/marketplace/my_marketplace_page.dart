import 'package:tinkuapp/widgets/common/loaders/app_loader.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../components/utils.dart';
import '../../controllers/marketplace/marketplace_controller.dart';
import '../../core/enums.dart';
import '../../helpers/error_message_helper.dart';
import '../../models/marketplace_model.dart';
import '../../models/product_model.dart';
import '../../providers/user_provider.dart';
import '../../services/business_service.dart';
import '../../services/marketplace_service.dart';
import '../../services/product_service.dart';
import '../../ui/themes/colors.dart';
import '../../widgets/common/app_tabs.dart';
import '../../widgets/common/navigation/custom_app_bar.dart';
import '../../widgets/guides/guide_widgets.dart';
import '../../widgets/selectors/business_filter_select.dart';
import '../business/products/product_form.dart';
import '../business/products/list_my_products.dart';
import 'marketplace_sales_orders_page.dart';
import 'publication_editor_page.dart';
import 'warehouses_page.dart';

class MyMarketplacePage extends StatefulWidget {
  const MyMarketplacePage({super.key});
  @override
  State<MyMarketplacePage> createState() => _MyMarketplacePageState();
}

class _MyMarketplacePageState extends State<MyMarketplacePage>
    with SingleTickerProviderStateMixin {
  late final MarketplaceController c;
  late final MarketplaceService service;
  late final TabController tabs;
  late final String preferenceKey;
  bool publicationsOnly = false;
  bool hasWarehouse = false;
  int warehousePending = 0;
  bool summaryFailed = false;

  @override
  void initState() {
    super.initState();
    final user = context.read<UserProvider>();
    preferenceKey = 'sales_business_${user.user?.id}';
    final auth = user.authService;
    service = MarketplaceService(auth);
    c = MarketplaceController(
      service,
      ProductService(auth),
      BusinessService(auth),
    )..addListener(_rebuild);
    tabs = TabController(length: 2, vsync: this)..addListener(_rebuild);
    Future.microtask(_initialize);
  }

  Future<void> _initialize() async {
    try {
      final preferences = await SharedPreferences.getInstance();
      if (!mounted) return;
      c.selectedBusinessId = preferences.getInt(preferenceKey) ?? 0;
    } catch (_) {
      /* Preferences must not prevent opening sales. */
    }
    if (!mounted) return;
    await Future.wait([c.loadMine(), _loadSummary()]);
    if (!mounted) return;
    if (c.error == null &&
        !c.businessSelectorItems.containsKey(c.selectedBusinessId)) {
      _selectBusiness(0);
    }
  }

  Future<void> _loadSummary() async {
    try {
      final summary = await service.getWarehouseWorkSummary();
      if (mounted) {
        setState(() {
          hasWarehouse = summary.hasWarehouse;
          warehousePending = summary.pendingCount;
          summaryFailed = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => summaryFailed = true);
    }
  }

  Future<void> _selectBusiness(int id) async {
    c.setSelectedBusiness(id);
    try {
      await (await SharedPreferences.getInstance()).setInt(preferenceKey, id);
    } catch (_) {
      /* Selection still works for this session. */
    }
  }

  @override
  void dispose() {
    c.removeListener(_rebuild);
    c.dispose();
    tabs.removeListener(_rebuild);
    tabs.dispose();
    super.dispose();
  }

  void _rebuild() {
    if (mounted) setState(() {});
  }

  Future<void> _publish({
    ProductModel? product,
    MarketplacePublicationModel? publication,
  }) async {
    if (c.loading || c.saving) return;
    final products = c.myProducts
        .where(
          (p) =>
              c.selectedBusinessId == 0 || p.businessId == c.selectedBusinessId,
        )
        .toList();
    final result = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => PublicationEditorPage(
          products: products,
          product: product,
          publication: publication,
        ),
      ),
    );
    if (!mounted || result != true) return;
    await c.refreshMine();
    if (mounted) showSnackbar('Publicación guardada.');
  }

  Future<void> _productForm({ProductModel? product}) async {
    int? businessId =
        product?.businessId ??
        (c.selectedBusinessId == 0 ? null : c.selectedBusinessId);
    businessId ??= await showDialog<int>(
      context: context,
      builder: (dialog) => SimpleDialog(
        title: const Text('¿A qué negocio pertenece?'),
        children: c.businesses
            .map(
              (b) => SimpleDialogOption(
                onPressed: () => Navigator.pop(dialog, b.id),
                child: Text(b.name),
              ),
            )
            .toList(),
      ),
    );
    if (!mounted || businessId == null) return;
    final result = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) =>
            ProductFormPage(businessId: businessId!, product: product),
      ),
    );
    if (mounted && result == true) await c.refreshMine();
  }

  Future<void> _status(MarketplacePublicationModel item, String status) async {
    if (c.saving) return;
    if (status == 'archived') {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (dialog) => AlertDialog(
          title: const Text('Archivar publicación'),
          content: Text(
            'Se quitará ${item.productName} del catálogo público. El producto seguirá en tu catálogo.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialog, false),
              child: const Text('Volver'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialog, true),
              child: const Text('Archivar'),
            ),
          ],
        ),
      );
      if (confirmed != true || !mounted) return;
    }
    try {
      await c.updateStatus(item, status);
    } catch (e) {
      if (mounted) showSnackbar(userFacingError(e), isError: true);
    }
  }

  ProductModel _productFor(MarketplacePublicationModel item) =>
      c.myProducts.firstWhere(
        (p) => p.id == item.productId,
        orElse: () => ProductModel(
          id: item.productId,
          businessId: item.businessId,
          categoryId: 0,
          name: item.productName,
          tinkuPrice: item.unitTinkuPrice?.toDouble(),
          status: ProductStatus.active,
          createdAt: DateTime.now(),
        ),
      );

  Future<void> _warehouse({bool deliveries = false}) async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => deliveries
            ? const MarketplaceSalesOrdersPage(warehouseOrders: true)
            : WarehousesPage(
                businessId: c.selectedBusinessId == 0
                    ? null
                    : c.selectedBusinessId,
                initialTask: WarehouseTask.settings,
              ),
      ),
    );
    if (mounted) await _loadSummary();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: AppColors.background,
    appBar: CustomAppBar(
      guideScreen: 'sales',
      title: 'Ventas',
      subtitle: 'Pedidos y productos',
      actions: [
        PopupMenuButton<String>(
          tooltip: 'Opciones de ventas',
          onSelected: (value) {
            if (value == 'publish') _publish();
            if (value == 'product') _productForm();
            if (value == 'settings') _warehouse();
          },
          itemBuilder: (_) => const [
            PopupMenuItem(value: 'publish', child: Text('Publicar producto')),
            PopupMenuItem(value: 'product', child: Text('Crear producto')),
            PopupMenuItem(value: 'settings', child: Text('Configurar retiros')),
          ],
        ),
      ],
    ),
    body: GuidePreparation(
      screen: 'sales',
      prepare: (_) async {
        tabs.index = 1;
      },
      child: Column(
        children: [
          if (c.businesses.isNotEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
              child: BusinessFilterSelect(
                value: c.businessSelectorItems.containsKey(c.selectedBusinessId)
                    ? c.selectedBusinessId
                    : 0,
                items: c.businessSelectorItems,
                onChanged: _selectBusiness,
              ),
            ),
          if (hasWarehouse && tabs.index == 0)
            ListTile(
              dense: true,
              leading: const Icon(Icons.local_shipping_outlined),
              title: const Text('Entregas del almacén'),
              subtitle: Text('$warehousePending por atender'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => _warehouse(deliveries: true),
            ),
          if (summaryFailed)
            TextButton(
              onPressed: _loadSummary,
              child: const Text('Reintentar consulta de entregas del almacén'),
            ),
          Expanded(
            child: AppTabs(
              controller: tabs,
              tabs: const ['Pedidos', 'Productos'],
              children: [
                MarketplaceSalesOrdersPage(
                  embedded: true,
                  businessId: c.selectedBusinessId,
                  onOrderChanged: _loadSummary,
                ),
                GuideTarget(id: 'sales.content', child: _products()),
              ],
            ),
          ),
        ],
      ),
    ),
  );

  Widget _catalogProducts() => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Wrap(
          spacing: 8,
          children: [
            ChoiceChip(
              label: const Text('Catálogo'),
              selected: true,
              onSelected: (_) {},
            ),
            ChoiceChip(
              label: const Text('Publicaciones'),
              selected: false,
              onSelected: (_) => setState(() => publicationsOnly = true),
            ),
          ],
        ),
      ),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: GuideTarget(
          id: 'sales.create',
          child: FilledButton.icon(
            onPressed: c.loading ? null : () => _publish(),
            icon: const Icon(Icons.add),
            label: const Text('Publicar producto'),
          ),
        ),
      ),
      Expanded(
        child: ListProductsPage(
          key: ValueKey(c.selectedBusinessId),
          embedded: true,
          businessId: c.selectedBusinessId,
          onPublish: (product) => _publish(product: product),
          onChanged: c.refreshMine,
          onSendStock: (product) async {
            await Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => WarehousesPage(
                  businessId: product.businessId,
                  productId: product.id,
                  initialTask: WarehouseTask.sending,
                ),
              ),
            );
            if (mounted) await c.refreshMine();
          },
        ),
      ),
    ],
  );

  Widget _products() {
    if (!publicationsOnly) return _catalogProducts();
    return AppLoader.refreshable(
      onRefresh: c.refreshMine,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 30),
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 4,
            children: [
              ChoiceChip(
                label: const Text('Catálogo'),
                selected: !publicationsOnly,
                onSelected: (_) => setState(() => publicationsOnly = false),
              ),
              ChoiceChip(
                label: const Text('Publicaciones'),
                selected: publicationsOnly,
                onSelected: (_) => setState(() => publicationsOnly = true),
              ),
            ],
          ),
          GuideTarget(
            id: 'sales.create',
            child: FilledButton.icon(
              onPressed: c.loading ? null : () => _publish(),
              icon: const Icon(Icons.add),
              label: const Text('Publicar producto'),
            ),
          ),
          if (c.loading)
            const Padding(
              padding: EdgeInsets.all(20),
              child: Center(child: AppLoader(fullscreen: false, compact: true)),
            ),
          if (c.error != null)
            Text(c.error!, style: const TextStyle(color: AppColors.error)),
          ...[
            if (!c.loading && c.visibleMine.isEmpty)
              const Padding(
                padding: EdgeInsets.all(20),
                child: Text('No hay publicaciones para este negocio.'),
              ),
            ...c.visibleMine.map(
              (item) => Card(
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        children: [
                          if (item.productImageUrl != null)
                            Padding(
                              padding: const EdgeInsets.only(right: 12),
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(10),
                                child: Image.network(
                                  item.productImageUrl!,
                                  width: 52,
                                  height: 52,
                                  fit: BoxFit.cover,
                                  errorBuilder: (_, __, ___) =>
                                      const Icon(Icons.inventory_2_outlined),
                                ),
                              ),
                            ),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  item.productName,
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                                Text(item.businessName),
                                Text(
                                  '${_statusLabel(item.status)} · ${item.publishedStock} uds. · ${item.displayUnitTinkuPrice ?? 0} Tinkus',
                                ),
                              ],
                            ),
                          ),
                          PopupMenuButton<String>(
                            onSelected: (value) {
                              if (value == 'details') {
                                showModalBottomSheet<void>(
                                  context: context,
                                  showDragHandle: true,
                                  builder: (_) => SafeArea(
                                    child: Padding(
                                      padding: const EdgeInsets.all(20),
                                      child: Text(
                                        'Invertido: ${item.chargedTinkus} Tinkus\nCosto actual: ${item.calculatedCostTinkus} Tinkus\nPrecio base: ${item.unitTinkuPrice ?? 0} Tinkus',
                                      ),
                                    ),
                                  ),
                                );
                              } else {
                                _status(item, value);
                              }
                            },
                            itemBuilder: (_) => [
                              const PopupMenuItem(
                                value: 'details',
                                child: Text('Ver costos'),
                              ),
                              if (item.status != 'archived')
                                PopupMenuItem(
                                  value: item.status == 'active'
                                      ? 'paused'
                                      : 'active',
                                  child: Text(
                                    item.status == 'active'
                                        ? 'Pausar'
                                        : 'Activar',
                                  ),
                                ),
                              if (item.status != 'archived')
                                const PopupMenuItem(
                                  value: 'archived',
                                  child: Text('Archivar'),
                                ),
                            ],
                          ),
                        ],
                      ),
                      if (item.status != 'archived')
                        OutlinedButton(
                          onPressed: c.saving
                              ? null
                              : () => _publish(
                                  product: _productFor(item),
                                  publication: item,
                                ),
                          child: const Text('Editar precio y cantidad'),
                        ),
                    ],
                  ),
                ),
              ),
            ),
            if (c.hasMoreMine)
              TextButton(
                onPressed: c.loadingMoreMine ? null : c.loadMoreMine,
                child: c.loadingMoreMine
                    ? const AppLoader(
                        fullscreen: false,
                        compact: true,
                        message: 'Cargando publicaciones...',
                      )
                    : Text(c.mineMoreError ?? 'Cargar más publicaciones'),
              ),
          ],
        ],
      ),
    );
  }
}

String _statusLabel(String status) => switch (status) {
  'active' => 'Activa',
  'paused' => 'Pausada',
  'sold_out' => 'Sin stock',
  'archived' => 'Archivada',
  _ => status,
};
