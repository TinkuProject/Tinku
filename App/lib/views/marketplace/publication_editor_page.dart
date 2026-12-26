import 'package:tinkuapp/widgets/common/loaders/app_loader.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/enums.dart';
import '../../helpers/error_message_helper.dart';
import '../../models/marketplace_model.dart';
import '../../models/product_model.dart';
import '../../providers/user_provider.dart';
import '../../services/marketplace_service.dart';
import '../../services/warehouse_service.dart';
import '../../ui/themes/colors.dart';
import '../../widgets/common/navigation/custom_app_bar.dart';
import 'warehouses_page.dart';

/// One route owns the draft, quote and submission; returning from setup keeps it.
class PublicationEditorPage extends StatefulWidget {
  const PublicationEditorPage({
    super.key,
    required this.products,
    this.product,
    this.publication,
  });
  final List<ProductModel> products;
  final ProductModel? product;
  final MarketplacePublicationModel? publication;

  @override
  State<PublicationEditorPage> createState() => _PublicationEditorPageState();
}

class _PublicationEditorPageState extends State<PublicationEditorPage> {
  final form = GlobalKey<FormState>();
  final stock = TextEditingController();
  final price = TextEditingController();
  late final MarketplaceService service;
  late final WarehouseService warehouses;
  ProductModel? selected;
  MarketplacePublicationModel? publication;
  MarketplacePublicationEstimateModel? quote;
  int step = 0;
  bool busy = false;
  bool needsSetup = false;
  String? error;
  String search = '';

  @override
  void initState() {
    super.initState();
    final auth = context.read<UserProvider>().authService;
    service = MarketplaceService(auth);
    warehouses = WarehouseService(auth);
    publication = widget.publication;
    if (widget.product != null) {
      _select(widget.product!);
      Future.microtask(_resolveExistingPublication);
    }
  }

  Future<void> _choose(ProductModel product) async {
    setState(() => _select(product));
    await _resolveExistingPublication();
  }

  Future<void> _resolveExistingPublication() async {
    if (!mounted || publication != null || selected == null || busy) return;
    setState(() => busy = true);
    try {
      final existing = await service.getMine(
        productId: selected!.id,
        limit: 100,
      );
      if (!mounted) return;
      final live = existing.where((p) => p.status != 'archived').firstOrNull;
      if (live != null) {
        setState(() {
          publication = live;
          stock.text = live.publishedStock.toString();
          price.text = live.unitTinkuPrice?.toString() ?? '';
        });
      }
    } catch (e) {
      if (mounted) setState(() => error = userFacingError(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  void _select(ProductModel value) {
    selected = value;
    stock.text = (publication?.publishedStock ?? value.stock ?? 0).toString();
    price.text =
        (publication?.unitTinkuPrice ?? value.tinkuPrice?.toInt())
            ?.toString() ??
        '';
    step = 1;
    error = null;
    needsSetup = false;
    quote = null;
  }

  @override
  void dispose() {
    stock.dispose();
    price.dispose();
    super.dispose();
  }

  Future<void> _configure() async {
    if (busy || selected == null) return;
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => WarehousesPage(
          businessId: selected!.businessId,
          initialTask: WarehouseTask.settings,
          returnAfterConfiguration: true,
        ),
      ),
    );
    if (!mounted) return;
    setState(() {
      needsSetup = false;
      error = null;
    });
    await _estimate();
  }

  Future<void> _estimate() async {
    if (busy || !(form.currentState?.validate() ?? false)) return;
    FocusScope.of(context).unfocus();
    setState(() {
      busy = true;
      error = null;
    });
    try {
      // Resolve an existing publication even if it was outside the loaded list.
      if (publication == null) {
        final existing = await service.getMine(
          productId: selected!.id,
          limit: 100,
        );
        final live = existing.where((item) => item.status != 'archived');
        if (live.isNotEmpty) publication = live.first;
      }
      final fulfillment = await warehouses.getBusinessFulfillment(
        selected!.businessId,
      );
      if (!fulfillment.pickupInStore &&
          !(fulfillment.warehouseDelivery &&
              fulfillment.warehouses.isNotEmpty)) {
        if (mounted) {
          setState(() {
            needsSetup = true;
            error =
                'Configura dónde se retirará este producto antes de publicarlo.';
          });
        }
        return;
      }
      final result = await service.estimatePublication(
        productId: selected!.id,
        publishedStock: int.parse(stock.text.trim()),
        unitTinkuPrice: int.parse(price.text.trim()),
      );
      if (mounted) {
        setState(() {
          quote = result;
          step = 2;
          needsSetup = false;
        });
      }
    } catch (e) {
      if (mounted) setState(() => error = userFacingError(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  int get debit {
    final difference =
        (quote?.costTinkus ?? 0) - (publication?.chargedTinkus ?? 0);
    return difference > 0 ? difference : 0;
  }

  Future<void> _save() async {
    if (busy || quote == null) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      if (publication != null) {
        await service.updatePublicationStock(
          publicationId: publication!.id,
          publishedStock: int.parse(stock.text.trim()),
          unitTinkuPrice: int.parse(price.text.trim()),
        );
      } else {
        await service.createPublication(
          productId: selected!.id,
          publishedStock: int.parse(stock.text.trim()),
          unitTinkuPrice: int.parse(price.text.trim()),
        );
      }
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      // Keep all input; a failed request must not discard the draft.
      if (mounted) setState(() => error = userFacingError(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final products = widget.products
        .where(
          (p) =>
              p.status == ProductStatus.active &&
              p.name.toLowerCase().contains(search.toLowerCase()),
        )
        .toList();
    return PopScope(
      canPop: !busy,
      child: Scaffold(
        backgroundColor: AppColors.background,
        appBar: CustomAppBar(
          title: publication == null
              ? 'Publicar producto'
              : 'Actualizar publicación',
        ),
        body: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(
              'Paso ${step + 1} de 3 · ${['Producto', 'Precio y cantidad', 'Revisar y confirmar'][step]}',
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 8),
            LinearProgressIndicator(value: (step + 1) / 3),
            const SizedBox(height: 20),
            if (step == 0) ...[
              TextField(
                decoration: const InputDecoration(
                  labelText: 'Buscar producto',
                  prefixIcon: Icon(Icons.search),
                ),
                onChanged: (value) => setState(() => search = value),
              ),
              if (products.isEmpty)
                const Padding(
                  padding: EdgeInsets.all(20),
                  child: Text(
                    'No hay productos activos. Crea o activa uno desde Productos.',
                  ),
                ),
              ...products.map(
                (p) => Card(
                  child: ListTile(
                    title: Text(p.name),
                    subtitle: Text('Stock disponible: ${p.stock ?? 0}'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: busy ? null : () => _choose(p),
                  ),
                ),
              ),
            ],
            if (step == 1)
              Form(
                key: form,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      selected!.name,
                      style: const TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'Stock disponible: ${selected!.stock ?? 'sin límite informado'}',
                    ),
                    const SizedBox(height: 20),
                    TextFormField(
                      controller: stock,
                      enabled: !busy,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Cantidad a publicar',
                        helperText:
                            'Esta cantidad estará disponible en Marketplace.',
                      ),
                      validator: (value) {
                        final n = int.tryParse(value?.trim() ?? '');
                        if (n == null || n < 0) {
                          return 'Ingresa una cantidad entera de 0 o más.';
                        }
                        if (selected!.stock != null && n > selected!.stock!) {
                          return 'Supera el stock disponible (${selected!.stock}).';
                        }
                        return null;
                      },
                    ),
                    const SizedBox(height: 16),
                    TextFormField(
                      controller: price,
                      enabled: !busy,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Precio base por unidad en Tinkus',
                      ),
                      validator: (value) =>
                          (int.tryParse(value?.trim() ?? '') ?? 0) <= 0
                          ? 'Ingresa un precio entero mayor a 0.'
                          : null,
                    ),
                    const SizedBox(height: 16),
                    const Text(
                      'Las compras se pagan con Tinkus. Antes de confirmar verás el precio público y el cargo por publicar.',
                    ),
                  ],
                ),
              ),
            if (step == 2 && quote != null) ...[
              Text(
                selected!.name,
                style: const TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 16),
              _QuoteLine('Cantidad', stock.text),
              _QuoteLine('Tu precio base por unidad', '${price.text} Tinkus'),
              _QuoteLine(
                'Precio público por unidad',
                '${quote!.displayUnitTinkuPrice} Tinkus',
              ),
              _QuoteLine(
                'Incremento al comprador',
                '${(quote!.serviceFeeRate * 100).toStringAsFixed(0)}%',
              ),
              _QuoteLine('Costo de publicación', '${quote!.costTinkus} Tinkus'),
              _QuoteLine(
                'Ya invertido',
                '${publication?.chargedTinkus ?? 0} Tinkus',
              ),
              const Divider(),
              _QuoteLine('A descontar ahora', '$debit Tinkus'),
              const SizedBox(height: 12),
              const Text(
                'El comprador paga el incremento. Si reduces stock o precio, no se devuelve lo ya invertido. La API valida el cargo al guardar.',
              ),
            ],
            if (error != null)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 16),
                child: Text(
                  error!,
                  style: const TextStyle(color: AppColors.error),
                ),
              ),
            if (needsSetup)
              OutlinedButton.icon(
                onPressed: busy ? null : _configure,
                icon: const Icon(Icons.storefront_outlined),
                label: const Text('Configurar retiro y volver'),
              ),
          ],
        ),
        bottomNavigationBar: AnimatedPadding(
          duration: const Duration(milliseconds: 150),
          padding: EdgeInsets.only(
            bottom: MediaQuery.viewInsetsOf(context).bottom,
          ),
          child: SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (step > 0)
                    TextButton(
                      onPressed: busy
                          ? null
                          : () => setState(() {
                              step = step == 2 ? 1 : 0;
                              error = null;
                              quote = null;
                              if (step == 0) publication = null;
                            }),
                      child: Text(
                        step == 2 ? 'Editar datos' : 'Cambiar producto',
                      ),
                    ),
                  if (step > 0)
                    FilledButton(
                      onPressed: busy
                          ? null
                          : step == 1
                          ? _estimate
                          : _save,
                      child: busy
                          ? const SizedBox(
                              height: 22,
                              width: 22,
                              child: AppLoader(
                                fullscreen: false,
                                compact: true,
                              ),
                            )
                          : Text(
                              step == 1
                                  ? 'Revisar costo'
                                  : 'Confirmar · $debit Tinkus',
                            ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _QuoteLine extends StatelessWidget {
  const _QuoteLine(this.label, this.value);
  final String label;
  final String value;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 7),
    child: Wrap(
      alignment: WrapAlignment.spaceBetween,
      spacing: 16,
      runSpacing: 4,
      children: [
        Text(label),
        Text(value, style: const TextStyle(fontWeight: FontWeight.w800)),
      ],
    ),
  );
}
