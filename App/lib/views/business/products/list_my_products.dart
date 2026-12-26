import 'package:flutter/material.dart';
import 'package:font_awesome_flutter/font_awesome_flutter.dart';
import 'package:provider/provider.dart';

import '../../../components/utils.dart';
import '../../../controllers/category/category_controller.dart';
import '../../../controllers/product/product_controller.dart';
import '../../../core/enums.dart';
import '../../../models/product_model.dart';
import '../../../providers/user_provider.dart';
import '../../../services/business_service.dart';
import '../../../services/category_service.dart';
import '../../../services/media_service.dart';
import '../../../services/product_service.dart';
import '../../../widgets/bars/filter_bar_products.dart';
import '../../../widgets/common/actions/app_fab.dart';
import '../../../widgets/common/actions/confirm_delete_action.dart';
import '../../../widgets/common/filtered_empty.dart';
import '../../../widgets/common/initial_empty_state.dart';
import '../../../widgets/common/loaders/app_loader.dart';
import '../../../widgets/common/navigation/custom_app_bar.dart';
import '../../../widgets/product/product_manage_card.dart';
import '../../../widgets/selectors/business_selector_dialog.dart';

import 'product_form.dart';

class ListProductsPage extends StatefulWidget {
  const ListProductsPage({
    super.key,
    this.embedded = false,
    this.businessId = 0,
    this.onPublish,
    this.onSendStock,
    this.onChanged,
  });
  final bool embedded;
  final int businessId;
  final Future<void> Function(ProductModel)? onPublish;
  final Future<void> Function(ProductModel)? onSendStock;
  final Future<void> Function()? onChanged;

  @override
  State<ListProductsPage> createState() => _ListProductsPageState();
}

class _ListProductsPageState extends State<ListProductsPage> {
  late ProductController c;
  late CategoryController categoryController;

  bool _initialized = false;
  String? _loadedUserId;
  Map<int, String> _categories = {};
  String search = '';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();

    final userProvider = context.watch<UserProvider>();
    final userId = userProvider.user?.id;
    if (_initialized && _loadedUserId == userId) return;

    if (_initialized) {
      c.removeListener(_rebuild);
      categoryController.removeListener(_rebuild);
      c.reset();
      categoryController.dispose();
    }

    final auth = userProvider.authService;

    c = ProductController(
      ProductService(auth),
      BusinessService(auth),
      MediaService(auth),
    );

    categoryController = CategoryController(CategoryService(auth));

    c.addListener(_rebuild);
    categoryController.addListener(_rebuild);
    _loadedUserId = userId;
    _categories = {};

    Future.microtask(() async {
      if (widget.embedded) c.setSelectedBusiness(widget.businessId);
      await c.loadMine();
      if (!mounted) return;
      await categoryController.load(CategoryEntityType.product);

      if (!mounted) return;
      setState(() {
        _categories = {
          for (final cat in categoryController.categories) cat.id: cat.name,
        };
      });
    });

    _initialized = true;
  }

  @override
  void dispose() {
    if (_initialized) {
      c.removeListener(_rebuild);
      categoryController.removeListener(_rebuild);
      c.dispose();
      categoryController.dispose();
    }
    super.dispose();
  }

  void _rebuild() {
    if (mounted) setState(() {});
  }

  Future<void> _openCreateProduct() async {
    if (!c.hasBusinesses) {
      showSnackbar("No tienes negocios disponibles.");
      return;
    }

    final items = Map<int, String>.from(c.businessSelectorItems)..remove(0);

    final selected =
        widget.embedded &&
            widget.businessId > 0 &&
            items.containsKey(widget.businessId) &&
            !c.disabledBusinessSelectorIds.contains(widget.businessId)
        ? widget.businessId
        : await showBusinessSelectorDialog(
            context: context,
            businessItems: items,
            disabledIds: c.disabledBusinessSelectorIds,
            disabledLabel: 'Pendiente',
            title: "Seleccionar negocio",
          );

    if (!mounted || selected == null) return;

    final result = await Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => ProductFormPage(businessId: selected)),
    );

    if (!mounted) return;

    if (result == true) {
      showSnackbar("Producto creado correctamente.");
      await c.refresh();
      if (mounted) await widget.onChanged?.call();
    }
  }

  Future<void> _confirmDelete(ProductModel product) async {
    await confirmAndDelete(
      context: context,
      title: '¿Eliminar producto?',
      message: '¿Seguro que deseas eliminar "${product.name}"?',
      onDelete: () async {
        await c.softDeleteProduct(product);
        if (mounted) await widget.onChanged?.call();
      },
      successMessage: 'Producto eliminado',
      errorMessage: 'Error al eliminar el producto',
    );
  }

  Future<void> _editProduct(ProductModel product) async {
    final result = await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) =>
            ProductFormPage(businessId: product.businessId, product: product),
      ),
    );

    if (!mounted) return;

    if (result == true) {
      showSnackbar("Producto actualizado correctamente.");
      await c.refresh();
      if (mounted) await widget.onChanged?.call();
    }
  }

  ({String label, Color color, IconData icon}) _statusMeta(ProductModel p) {
    switch (p.status) {
      case ProductStatus.active:
        return (label: 'Activo', color: Colors.green, icon: Icons.check_circle);
      case ProductStatus.out_of_stock:
        return (
          label: 'Sin stock',
          color: Colors.orange,
          icon: Icons.inventory_2_outlined,
        );
      case ProductStatus.inactive:
        return (
          label: 'Inactivo',
          color: Colors.grey,
          icon: Icons.pause_circle,
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    if (widget.embedded) return _compactCatalog();
    final isLoading = c.loading;
    final hasData = c.hasData;
    final filtered = c.filteredProducts;
    final isFilteredEmpty = filtered.isEmpty && hasData;

    return Scaffold(
      appBar: const CustomAppBar(title: 'Productos'),
      body: Stack(
        children: [
          Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 12, 12, 0),
                child: FilterBarProducts(
                  order: c.filterOrder,
                  business: c.selectedBusiness,
                  businessItems: c.businessSelectorItems,
                  onOrder: c.setFilterOrder,
                  onBusiness: c.setSelectedBusiness,
                ),
              ),
              const SizedBox(height: 12),
              Expanded(
                child: isLoading
                    ? const SizedBox.shrink()
                    : !hasData
                    ? InitialEmptyState(
                        icon: FontAwesomeIcons.box,
                        title: "No tienes productos",
                        description:
                            "Crea tu primer producto eligiendo un negocio.",
                        actionLabel: "Crear producto",
                        onCreate: _openCreateProduct,
                      )
                    : isFilteredEmpty
                    ? FilteredEmptyState(
                        title: "No hay productos con estos filtros",
                        subtitle: "Prueba cambiando los filtros o limpiándolos",
                        onAction: () {
                          c.resetFilters();
                        },
                      )
                    : AppLoader.refreshable(
                        onRefresh: c.refresh,
                        child: ListView.builder(
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: const EdgeInsets.fromLTRB(12, 0, 12, 100),
                          itemCount: filtered.length,
                          itemBuilder: (context, index) {
                            final product = filtered[index];
                            final meta = _statusMeta(product);

                            final imageUrl = c.imageFor(product.id) ?? '';

                            final categoryName =
                                _categories[product.categoryId] ??
                                'Sin categoría';

                            return Padding(
                              padding: const EdgeInsets.symmetric(vertical: 6),
                              child: ProductManageCard(
                                title: product.name,
                                category: categoryName,
                                business: c.businessNameFor(product.businessId),
                                imageUrl: imageUrl,
                                statusLabel: meta.label,
                                statusColor: meta.color,
                                statusIcon: meta.icon,
                                description: product.description,
                                price: product.price != null
                                    ? 'Bs ${product.price!.toStringAsFixed(2)}'
                                    : null,
                                tinkuPrice: product.tinkuPrice != null
                                    ? 'T ${product.tinkuPrice!.toStringAsFixed(2)}'
                                    : null,
                                stock: product.stock?.toString(),
                                onEdit: () => _editProduct(product),
                                onDelete: () => _confirmDelete(product),
                              ),
                            );
                          },
                        ),
                      ),
              ),
            ],
          ),
          if (isLoading) const AppLoader(message: "Cargando tus productos..."),
        ],
      ),
      floatingActionButton: !hasData
          ? null
          : AppFAB(
              icon: FontAwesomeIcons.plus,
              label: "Agregar producto",
              onPressed: _openCreateProduct,
            ),
    );
  }

  Widget _compactCatalog() {
    final products = c.filteredProducts
        .where((p) => p.name.toLowerCase().contains(search.toLowerCase()))
        .toList();
    return AppLoader.refreshable(
      onRefresh: c.refresh,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
            child: TextField(
              decoration: const InputDecoration(
                labelText: 'Buscar producto',
                prefixIcon: Icon(Icons.search),
              ),
              onChanged: (value) => setState(() => search = value),
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: FilterBarProducts(
              order: c.filterOrder,
              onOrder: c.setFilterOrder,
            ),
          ),
          TextButton.icon(
            onPressed: _openCreateProduct,
            icon: const Icon(Icons.add),
            label: const Text('Crear producto'),
          ),

          if (c.loading)
            const Padding(
              padding: EdgeInsets.all(20),
              child: Center(child: AppLoader(fullscreen: false, compact: true)),
            ),
          if (c.error != null)
            Column(
              children: [
                Text(c.error!, style: const TextStyle(color: Colors.red)),
                TextButton(
                  onPressed: c.refresh,
                  child: const Text('Reintentar'),
                ),
              ],
            ),
          if (!c.loading && c.error == null && products.isEmpty)
            const Padding(
              padding: EdgeInsets.all(20),
              child: Text('No hay productos con estos filtros.'),
            ),
          ...products.map((product) {
            final meta = _statusMeta(product);
            final image = c.imageFor(product.id);
            return Card(
              child: ListTile(
                leading: SizedBox(
                  width: 48,
                  height: 48,
                  child: image?.isNotEmpty == true
                      ? ClipRRect(
                          borderRadius: BorderRadius.circular(8),
                          child: Image.network(
                            image!,
                            fit: BoxFit.cover,
                            errorBuilder: (_, __, ___) =>
                                const Icon(Icons.inventory_2_outlined),
                          ),
                        )
                      : const Icon(Icons.inventory_2_outlined),
                ),
                title: Text(product.name),
                subtitle: Text(
                  '${c.businessNameFor(product.businessId)} · ${_categories[product.categoryId] ?? 'Sin categoría'}\n${meta.label} · Stock: ${product.stock ?? 0} · ${product.tinkuPrice?.toStringAsFixed(0) ?? '-'} Tinkus${product.price == null ? '' : ' · Bs ${product.price!.toStringAsFixed(2)}'}',
                ),
                onTap: () => _editProduct(product),
                trailing: PopupMenuButton<String>(
                  onSelected: (value) async {
                    if (value == 'edit') await _editProduct(product);
                    if (value == 'delete') await _confirmDelete(product);
                    if (value == 'publish') {
                      await widget.onPublish?.call(product);
                      if (mounted) await c.refresh();
                    }
                    if (value == 'send') {
                      await widget.onSendStock?.call(product);
                      if (mounted) await c.refresh();
                    }
                  },
                  itemBuilder: (_) => [
                    const PopupMenuItem(
                      value: 'edit',
                      child: Text('Editar producto'),
                    ),
                    if (product.status == ProductStatus.active &&
                        widget.onPublish != null)
                      const PopupMenuItem(
                        value: 'publish',
                        child: Text('Publicar o actualizar'),
                      ),
                    if (product.status == ProductStatus.active &&
                        widget.onSendStock != null)
                      const PopupMenuItem(
                        value: 'send',
                        child: Text('Enviar stock al almacén'),
                      ),
                    const PopupMenuItem(
                      value: 'delete',
                      child: Text('Eliminar producto'),
                    ),
                  ],
                ),
              ),
            );
          }),
        ],
      ),
    );
  }
}
