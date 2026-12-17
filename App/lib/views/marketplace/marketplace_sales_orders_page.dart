import '../../widgets/guides/guide_widgets.dart';
import '../../controllers/guides/guide_controller.dart';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../helpers/error_message_helper.dart';
import '../../models/marketplace_model.dart';
import '../../providers/user_provider.dart';
import '../../services/marketplace_service.dart';
import '../../ui/themes/colors.dart';
import '../../widgets/common/empty/app_empty.dart';
import '../../widgets/common/loaders/app_loader.dart';
import '../../widgets/common/navigation/custom_app_bar.dart';
import '../../widgets/marketplace/marketplace_pickup_code_dialog.dart';
import '../../widgets/marketplace/marketplace_pickup_scanner_page.dart';
import '../../widgets/marketplace/order_condition_photo.dart';

class MarketplaceSalesOrdersPage extends StatefulWidget {
  const MarketplaceSalesOrdersPage({super.key, this.warehouseOrders = false});
  final bool warehouseOrders;

  @override
  State<MarketplaceSalesOrdersPage> createState() =>
      _MarketplaceSalesOrdersPageState();
}

class _MarketplaceSalesOrdersPageState
    extends State<MarketplaceSalesOrdersPage> {
  late final MarketplaceService service;
  final List<MarketplaceOrderModel> orders = [];
  bool loading = true;
  bool saving = false;
  bool validationOpen = false;
  bool readySheetOpen = false;
  bool loadingMore = false;
  bool hasMore = true;
  static const pageSize = 20;
  String? error;

  @override
  void initState() {
    super.initState();
    service = MarketplaceService(context.read<UserProvider>().authService);
    Future.microtask(load);
  }

  Future<void> load({bool reset = true}) async {
    if (!mounted || loadingMore) return;
    setState(() {
      if (reset) {
        loading = true;
      } else {
        loadingMore = true;
      }
      error = null;
    });
    try {
      final offset = reset ? 0 : orders.length;
      final data = widget.warehouseOrders
          ? await service.getWarehouseOrders(limit: pageSize, offset: offset)
          : await service.getSalesOrders(limit: pageSize, offset: offset);
      if (!mounted) return;
      setState(() {
        if (reset) orders.clear();
        final existing = orders.map((order) => order.id).toSet();
        orders.addAll(data.where((order) => !existing.contains(order.id)));
        hasMore = data.length == pageSize;
      });
    } catch (e) {
      if (mounted) setState(() => error = userFacingError(e));
    } finally {
      if (mounted) {
        setState(() {
          loading = false;
          loadingMore = false;
        });
      }
    }
  }

  Future<void> changeStatus(MarketplaceOrderModel order, String status) async {
    if (saving || validationOpen) return;
    setState(() => saving = true);
    try {
      if (status == 'ready_for_pickup') {
        setState(() => readySheetOpen = true);
        final saved = await showModalBottomSheet<bool>(
          context: context,
          isScrollControlled: true,
          isDismissible: false,
          enableDrag: false,
          builder: (_) => OrderReadySheet(
            alreadyReady: order.status == 'ready_for_pickup',
            onConfirm: (photo) => widget.warehouseOrders
                ? service.markWarehouseOrderReady(
                    order.id,
                    conditionPhoto: photo,
                  )
                : service.updateSalesOrderStatus(
                    order.id,
                    status,
                    conditionPhoto: photo,
                  ),
          ),
        );
        if (saved != true) return;
      } else {
        await service.updateSalesOrderStatus(order.id, status);
      }
      await load();
      if (mounted) showMessage('Pedido actualizado.');
    } catch (e) {
      if (mounted) showMessage(userFacingError(e), error: true);
    } finally {
      if (mounted) {
        setState(() {
          saving = false;
          readySheetOpen = false;
        });
      }
    }
  }

  Future<void> rejectOrder(MarketplaceOrderModel order) async {
    if (saving || validationOpen) return;
    var reasonInput = '';
    final reason = await showDialog<String>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (dialogContext, setDialogState) => AlertDialog(
          title: const Text('No puedo completar el pedido'),
          content: TextField(
            onChanged: (value) => setDialogState(() => reasonInput = value),
            minLines: 3,
            maxLines: 5,
            maxLength: 500,
            decoration: const InputDecoration(
              labelText: 'Motivo *',
              hintText: 'Explica por qué no puedes completar esta venta',
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: const Text('Volver'),
            ),
            FilledButton(
              onPressed: reasonInput.trim().length < 10
                  ? null
                  : () => Navigator.pop(dialogContext, reasonInput.trim()),
              child: const Text('Cancelar y devolver'),
            ),
          ],
        ),
      ),
    );
    if (reason == null || !mounted) return;

    setState(() => saving = true);
    try {
      await service.rejectSalesOrder(order.id, reason);
      await load();
      if (mounted) showMessage('Pedido cancelado y Tinkus devueltos.');
    } catch (e) {
      if (mounted) showMessage(userFacingError(e), error: true);
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  Future<void> openValidation() async {
    if (!mounted || saving || validationOpen) return;
    setState(() => validationOpen = true);
    try {
      final mode = await chooseValidationMode();
      if (!mounted || mode == null) return;

      String? code;
      if (mode == 'scan') {
        final route = MaterialPageRoute<String>(
          builder: (_) => const MarketplacePickupScannerPage(),
        );
        code = await Navigator.of(context).push(route);
        await route.completed;
      } else {
        code = await askCode();
      }
      if (!mounted || code == null || code.trim().isEmpty) return;
      await validate(code);
    } finally {
      if (mounted) setState(() => validationOpen = false);
    }
  }

  Future<String?> chooseValidationMode() async {
    ModalRoute<String>? sheetRoute;
    var selected = false;
    final mode = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      backgroundColor: AppColors.surface,
      builder: (sheetContext) {
        sheetRoute = ModalRoute.of<String>(sheetContext);
        void selectMode(String mode) {
          if (selected || sheetRoute?.isCurrent != true) return;
          selected = true;
          Navigator.of(sheetContext).pop(mode);
        }

        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Validar entrega',
                  style: TextStyle(
                    color: AppColors.textPrimary,
                    fontSize: 18,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 8),
                const Text(
                  'Escanea el QR o ingresa la clave que muestra el comprador.',
                  style: TextStyle(color: AppColors.textSecondary),
                ),
                const SizedBox(height: 16),
                FilledButton.icon(
                  onPressed: () => selectMode('scan'),
                  icon: const Icon(Icons.qr_code_scanner),
                  label: const Text('Escanear QR'),
                ),
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: () => selectMode('code'),
                  icon: const Icon(Icons.password_outlined),
                  label: const Text('Ingresar clave'),
                ),
              ],
            ),
          ),
        );
      },
    );
    // A popped route can still have widgets mounted during its exit animation.
    await sheetRoute?.completed;
    return mode;
  }

  Future<String?> askCode() async {
    final navigator = Navigator.of(context, rootNavigator: true);
    final route = DialogRoute<String>(
      context: context,
      traversalEdgeBehavior: TraversalEdgeBehavior.closedLoop,
      themes: InheritedTheme.capture(from: context, to: navigator.context),
      builder: (_) => const MarketplacePickupCodeDialog(),
    );
    final code = await navigator.push(route);
    // Wait for the field and focus to be unmounted before refreshing orders.
    await route.completed;
    return code;
  }

  Future<void> validate(String code) async {
    if (!mounted || saving) return;
    setState(() => saving = true);
    try {
      await service.validatePickupCode(code);
      await load();
      if (mounted) showMessage('Entrega validada correctamente.');
    } catch (e) {
      if (mounted) showMessage(userFacingError(e), error: true);
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  void showMessage(String message, {bool error = false}) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Row(
          children: [
            Icon(
              error ? Icons.error_outline : Icons.check_circle_outline,
              color: Colors.white,
            ),
            const SizedBox(width: 10),
            Expanded(child: Text(message)),
          ],
        ),
        backgroundColor: error ? AppColors.error : AppColors.darkBlue,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final displayOrders = [...orders];
    final screen = widget.warehouseOrders ? 'warehouse-orders' : 'sales-orders';
    final step = context.watch<GuideController?>()?.step;
    if (step?.screen == screen &&
        ['preparation', 'condition'].contains(step?.target)) {
      int priority(MarketplaceOrderModel order) => step!.target == 'preparation'
          ? (_nextOrderStatus(order, widget.warehouseOrders) != null ? 1 : 0)
          : (_hasConditionTarget(order, widget.warehouseOrders) ? 1 : 0);
      displayOrders.sort((a, b) => priority(b).compareTo(priority(a)));
    }
    return Scaffold(
      appBar: CustomAppBar(
        guideScreen: widget.warehouseOrders
            ? 'warehouse-orders'
            : 'sales-orders',
        title: widget.warehouseOrders
            ? 'Retiros del almacén'
            : 'Pedidos recibidos',
        subtitle: widget.warehouseOrders
            ? 'Pedidos y entregas a compradores'
            : 'Preparación y entrega de tus ventas',
        actions: [
          GuideTarget(
            id: '${widget.warehouseOrders ? 'warehouse-orders' : 'sales-orders'}.validate',
            child: IconButton(
              tooltip: 'Validar retiro',
              onPressed: saving || validationOpen ? null : openValidation,
              icon: const Icon(Icons.qr_code_scanner),
            ),
          ),
        ],
      ),
      backgroundColor: AppColors.background,
      body: GuideTarget(
        id: 'sales-orders.content',
        child: Stack(
          children: [
            if (error != null && orders.isEmpty)
              Center(
                child: AppEmptyState(
                  icon: Icons.error_outline,
                  title: 'No se pudieron cargar los pedidos',
                  subtitle: error!,
                  iconColor: AppColors.error,
                ),
              )
            else if (!loading && orders.isEmpty)
              Center(
                child: GuideTarget(
                  id: '$screen.empty',
                  child: const AppEmptyState(
                    icon: Icons.receipt_long_outlined,
                    title: 'Todavía no recibiste pedidos',
                    subtitle:
                        'Las compras de tus publicaciones aparecerán acá.',
                    iconColor: AppColors.darkBlue,
                  ),
                ),
              )
            else
              RefreshIndicator(
                onRefresh: load,
                child: ListView.builder(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 30),
                  itemCount: displayOrders.length + (hasMore ? 1 : 0),
                  itemBuilder: (_, index) => index == displayOrders.length
                      ? Center(
                          child: TextButton.icon(
                            onPressed: loadingMore
                                ? null
                                : () => load(reset: false),
                            icon: const Icon(Icons.expand_more),
                            label: Text(
                              loadingMore ? 'Cargando...' : 'Cargar más',
                            ),
                          ),
                        )
                      : _SalesOrderCard(
                          order: displayOrders[index],
                          warehouseOrders: widget.warehouseOrders,
                          onStatus: (status) =>
                              changeStatus(displayOrders[index], status),
                          onReject: () => rejectOrder(displayOrders[index]),
                          onValidate: openValidation,
                        ),
                ),
              ),
            if (loading || (saving && !readySheetOpen))
              AppLoader(
                message: saving
                    ? 'Actualizando pedido...'
                    : 'Cargando pedidos...',
              ),
          ],
        ),
      ),
    );
  }
}

String? _nextOrderStatus(MarketplaceOrderModel order, bool warehouseOrders) {
  if (warehouseOrders) {
    return {'paid', 'preparing', 'in_delivery'}.contains(order.status)
        ? 'ready_for_pickup'
        : null;
  }
  if (order.status == 'paid') return 'preparing';
  return order.status == 'preparing' && order.fulfillment == 'pickup'
      ? 'ready_for_pickup'
      : null;
}

bool _hasConditionTarget(MarketplaceOrderModel order, bool warehouseOrders) =>
    order.conditionPhotoUrl?.isNotEmpty == true ||
    (order.status == 'ready_for_pickup' &&
        (warehouseOrders || order.fulfillment == 'pickup') &&
        order.pickupExpiresAt?.isAfter(DateTime.now()) == true);

class _SalesOrderCard extends StatelessWidget {
  const _SalesOrderCard({
    required this.order,
    required this.onStatus,
    required this.onReject,
    required this.onValidate,
    this.warehouseOrders = false,
  });
  final bool warehouseOrders;

  final MarketplaceOrderModel order;
  final ValueChanged<String> onStatus;
  final VoidCallback onReject;
  final VoidCallback onValidate;

  @override
  Widget build(BuildContext context) {
    final buyer = order.buyerName?.trim().isNotEmpty == true
        ? order.buyerName!
        : '@${order.buyerUsername ?? 'usuario'}';
    final date = order.createdAt == null
        ? ''
        : DateFormat('dd/MM/yyyy HH:mm').format(order.createdAt!.toLocal());
    final nextStatus = _nextOrderStatus(order, warehouseOrders);
    final screen = warehouseOrders ? 'warehouse-orders' : 'sales-orders';

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Pedido #${order.id}',
                  style: const TextStyle(
                    color: AppColors.textPrimary,
                    fontWeight: FontWeight.w800,
                    fontSize: 16,
                  ),
                ),
              ),
              Text(
                _salesStatusLabel(order.status),
                style: const TextStyle(
                  color: AppColors.darkBlue,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            '$buyer${date.isEmpty ? '' : ' · $date'}',
            style: const TextStyle(color: AppColors.textSecondary),
          ),
          if (order.status != 'delivered' && order.status != 'cancelled') ...[
            const SizedBox(height: 8),
            const Text(
              'Los Tinkus de la venta se acreditan cuando se confirma la entrega.',
              style: TextStyle(color: AppColors.textSecondary, fontSize: 12),
            ),
          ],
          const Divider(height: 24),
          ...order.items.map(
            (item) => Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      item.productName,
                      style: const TextStyle(
                        color: AppColors.textPrimary,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  Text(
                    '${item.quantity} x ${item.unitTinkuPrice ?? 0} T',
                    style: const TextStyle(color: AppColors.textSecondary),
                  ),
                ],
              ),
            ),
          ),
          Text(
            order.fulfillment == 'pickup'
                ? 'Retiro en ${order.pickupBusinessName ?? 'tienda'}'
                : 'Entrega mediante ${order.warehouseName ?? 'almacén'}',
            style: const TextStyle(
              color: AppColors.textSecondary,
              fontSize: 12,
            ),
          ),
          GuideTarget(
            id: '$screen.condition',
            available: order.conditionPhotoUrl?.isNotEmpty == true,
            child: OrderConditionPhoto(order: order),
          ),
          if (order.status == 'preparing' &&
              order.fulfillment == 'warehouse_delivery' &&
              !warehouseOrders)
            const Padding(
              padding: EdgeInsets.only(top: 8),
              child: Text(
                'El encargado del almacén debe marcar el pedido listo desde Almacenes → Pedidos para retirar.',
                style: TextStyle(color: AppColors.textSecondary),
              ),
            ),
          if (order.status == 'ready_for_pickup' &&
              (warehouseOrders || order.fulfillment == 'pickup') &&
              order.pickupExpiresAt?.isAfter(DateTime.now()) == true) ...[
            if (order.conditionPhotoUrl == null)
              GuideTarget(
                id: '$screen.condition',
                child: OutlinedButton.icon(
                  onPressed: () => onStatus('ready_for_pickup'),
                  icon: const Icon(Icons.add_a_photo_outlined),
                  label: const Text('Registrar estado del producto'),
                ),
              ),
            FilledButton.icon(
              onPressed: onValidate,
              icon: const Icon(Icons.qr_code_scanner),
              label: const Text('Validar retiro con QR o código'),
            ),
          ],
          if (nextStatus != null) ...[
            const SizedBox(height: 12),
            GuideTarget(
              id: '$screen.preparation',
              child: SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  onPressed: () => onStatus(nextStatus),
                  icon: Icon(
                    nextStatus == 'preparing'
                        ? Icons.inventory_2_outlined
                        : Icons.storefront_outlined,
                  ),
                  label: Text(
                    nextStatus == 'preparing'
                        ? 'Comenzar preparación'
                        : 'Marcar listo para retirar',
                  ),
                ),
              ),
            ),
          ],
          if (!warehouseOrders &&
              (order.status == 'paid' || order.status == 'preparing')) ...[
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              child: TextButton.icon(
                onPressed: onReject,
                icon: const Icon(Icons.cancel_outlined),
                label: const Text('No puedo completar el pedido'),
              ),
            ),
          ],
          if (order.status == 'cancelled' &&
              order.cancellationReason?.isNotEmpty == true) ...[
            const SizedBox(height: 8),
            Text(
              'Motivo: ${order.cancellationReason}',
              style: const TextStyle(color: AppColors.textSecondary),
            ),
          ],
        ],
      ),
    );
  }
}

String _salesStatusLabel(String status) => switch (status) {
  'paid' => 'Pagado',
  'preparing' => 'Preparando',
  'ready_for_pickup' => 'Listo',
  'in_delivery' => 'En camino',
  'delivered' => 'Entregado',
  'cancelled' => 'Cancelado',
  _ => 'Pendiente',
};
