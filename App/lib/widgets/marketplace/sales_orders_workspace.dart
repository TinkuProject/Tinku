part of '../../views/marketplace/marketplace_sales_orders_page.dart';

Widget _buildSalesOrdersWorkspace(
  _MarketplaceSalesOrdersPageState state,
  BuildContext context,
) {
  final warehouse = state.widget.warehouseOrders;
  final screen = warehouse ? 'warehouse-orders' : 'sales-orders';
  final display = [...state.orders];
  final step = context.watch<GuideController?>()?.step;
  if (step?.screen == screen &&
      ['preparation', 'condition'].contains(step?.target)) {
    int priority(MarketplaceOrderModel order) => step!.target == 'preparation'
        ? (_nextOrderStatus(order, warehouse) != null ? 1 : 0)
        : (_hasConditionTarget(order, warehouse) ? 1 : 0);
    display.sort((a, b) => priority(b).compareTo(priority(a)));
  }
  final scanner = GuideTarget(
    id: '$screen.validate',
    child: IconButton(
      tooltip: 'Buscar retiro con QR o clave',
      onPressed: state.saving || state.validationOpen
          ? null
          : () => state.openValidation(),
      icon: const Icon(Icons.qr_code_scanner),
    ),
  );
  final body = GuideTarget(
    id: '$screen.content',
    child: Column(
      children: [
        GuideTarget(
          id: '$screen.filters',
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Row(
              children: [
                Expanded(
                  child: SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        for (final entry in const {
                          'attention': 'Por atender',
                          'in_progress': 'En curso',
                          'history': 'Historial',
                        }.entries)
                          Padding(
                            padding: const EdgeInsets.only(right: 8),
                            child: ChoiceChip(
                              label: Text(entry.value),
                              selected: state.queue == entry.key,
                              onSelected: state.saving
                                  ? null
                                  : (_) => state.selectQueue(entry.key),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
                if (state.widget.embedded) scanner,
              ],
            ),
          ),
        ),
        Expanded(
          child: Stack(
            children: [
              AppLoader.refreshable(
                onRefresh: state.load,
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                  children: [
                    if (state.error != null)
                      Padding(
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          children: [
                            Text(
                              state.error!,
                              style: const TextStyle(color: AppColors.error),
                            ),
                            TextButton(
                              onPressed: state.load,
                              child: const Text('Reintentar'),
                            ),
                          ],
                        ),
                      ),
                    if (!state.loading &&
                        state.error == null &&
                        display.isEmpty)
                      GuideTarget(
                        id: '$screen.empty',
                        child: const Padding(
                          padding: EdgeInsets.symmetric(vertical: 36),
                          child: AppEmptyState(
                            icon: Icons.task_alt,
                            title: 'Sin pedidos en esta sección',
                            subtitle: 'Puedes revisar En curso o Historial.',
                            iconColor: AppColors.darkBlue,
                          ),
                        ),
                      ),
                    ...display.map(
                      (order) => _CompactSalesOrderCard(
                        order: order,
                        warehouseOrders: warehouse,
                        onOpen: () => state.openDetail(order),
                        onAction: state.saving || state.validationOpen
                            ? null
                            : () {
                                final next = _nextOrderStatus(order, warehouse);
                                if (next != null) {
                                  state.changeStatus(order, next);
                                } else if (_canValidateOrder(
                                  order,
                                  warehouse,
                                )) {
                                  state.openValidation(expectedOrder: order);
                                } else {
                                  state.openDetail(order);
                                }
                              },
                      ),
                    ),
                    if (state.hasMore && !state.loading)
                      Center(
                        child: TextButton.icon(
                          onPressed: state.loadingMore
                              ? null
                              : () => state.load(reset: false),
                          icon: state.loadingMore
                              ? const AppLoader(
                                  fullscreen: false,
                                  compact: true,
                                  message: 'Cargando pedidos...',
                                )
                              : const Icon(Icons.expand_more),
                          label: Text(
                            state.loadingMore ? 'Cargando...' : 'Cargar más',
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              if (state.loading || (state.saving && !state.readySheetOpen))
                AppLoader(
                  message: state.saving
                      ? 'Actualizando pedido...'
                      : 'Cargando pedidos...',
                ),
            ],
          ),
        ),
      ],
    ),
  );
  if (state.widget.embedded) return body;
  return Scaffold(
    backgroundColor: AppColors.background,
    appBar: CustomAppBar(
      guideScreen: screen,
      title: warehouse ? 'Entregas del almacén' : 'Pedidos recibidos',
      subtitle: 'Preparación y retiro',
      actions: [scanner],
    ),
    body: body,
  );
}

bool _canValidateOrder(MarketplaceOrderModel order, bool warehouse) =>
    order.status == 'ready_for_pickup' &&
    (warehouse || order.fulfillment == 'pickup') &&
    order.pickupExpiresAt?.isAfter(DateTime.now()) == true;

String _orderTask(MarketplaceOrderModel order, bool warehouse) {
  if (order.status == 'cancelled') {
    return 'Pedido cancelado. Consulta el motivo y los movimientos.';
  }
  if (order.status == 'delivered') {
    return 'Entrega confirmada. Consulta el detalle de la liquidación.';
  }
  if (order.status == 'ready_for_pickup' &&
      order.pickupExpiresAt?.isAfter(DateTime.now()) != true) {
    return 'El plazo de retiro venció. No entregues con este código; revisa el estado actualizado.';
  }
  if (_canValidateOrder(order, warehouse)) {
    return 'Tu tarea: entregar al comprador y validar su QR o clave.';
  }
  if (warehouse && _nextOrderStatus(order, true) != null) {
    return 'Tu tarea: comprobar el pedido y marcarlo listo. Puedes adjuntar una foto opcional.';
  }
  if (order.status == 'paid') {
    return 'Tu tarea: comenzar a preparar los productos comprados.';
  }
  if (order.status == 'preparing' && order.fulfillment == 'pickup') {
    return 'Tu tarea: terminar la preparación y marcar listo para retirar.';
  }
  if (order.fulfillment == 'warehouse_delivery') {
    return 'Siguiente responsable: el almacén debe verificar y marcar listo para retirar.';
  }
  return 'Esperando el siguiente paso. Actualiza para consultar el estado vigente.';
}

String _primaryLabel(MarketplaceOrderModel order, bool warehouse) {
  final next = _nextOrderStatus(order, warehouse);
  if (next == 'preparing') return 'Preparar pedido';
  if (next == 'ready_for_pickup') return 'Marcar listo';
  if (_canValidateOrder(order, warehouse)) return 'Validar retiro';
  return 'Ver detalle';
}

class _CompactSalesOrderCard extends StatelessWidget {
  const _CompactSalesOrderCard({
    required this.order,
    required this.warehouseOrders,
    required this.onOpen,
    this.onAction,
  });
  final MarketplaceOrderModel order;
  final bool warehouseOrders;
  final VoidCallback onOpen;
  final VoidCallback? onAction;
  @override
  Widget build(BuildContext context) {
    final item = order.items.firstOrNull;
    final expiry = order.pickupExpiresAt;
    final urgent =
        order.status == 'ready_for_pickup' &&
        expiry != null &&
        expiry.isAfter(DateTime.now()) &&
        expiry.difference(DateTime.now()) <= const Duration(hours: 24);
    final screen = warehouseOrders ? 'warehouse-orders' : 'sales-orders';
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      color: AppColors.surface,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            InkWell(
              onTap: onOpen,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(10),
                    child: SizedBox(
                      width: 56,
                      height: 56,
                      child: item?.productImageUrl != null
                          ? Image.network(
                              item!.productImageUrl!,
                              fit: BoxFit.cover,
                              errorBuilder: (_, __, ___) =>
                                  const Icon(Icons.inventory_2_outlined),
                            )
                          : const Icon(Icons.inventory_2_outlined),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Pedido #${order.id} · ${_salesStatusLabel(order.status)}',
                          style: const TextStyle(fontWeight: FontWeight.w800),
                        ),
                        Text(
                          item?.productName ?? 'Pedido',
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                        Text(
                          '${order.items.fold<int>(0, (n, item) => n + item.quantity)} unidades · ${order.fulfillment == 'pickup' ? 'Tienda' : 'Almacén'}',
                          style: const TextStyle(
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const Icon(Icons.chevron_right),
                ],
              ),
            ),
            if (expiry != null && order.status == 'ready_for_pickup')
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(
                  '${urgent ? 'Vence pronto · ' : 'Plazo: '}${DateFormat('dd/MM HH:mm').format(expiry.toLocal())}',
                  style: TextStyle(
                    color: urgent ? AppColors.error : AppColors.textSecondary,
                    fontWeight: urgent ? FontWeight.w700 : FontWeight.normal,
                  ),
                ),
              ),
            if (_hasConditionTarget(order, warehouseOrders))
              Align(
                alignment: Alignment.centerLeft,
                child: GuideTarget(
                  id: '$screen.condition',
                  child: TextButton.icon(
                    onPressed: onOpen,
                    icon: const Icon(Icons.photo_camera_outlined, size: 18),
                    label: Text(
                      order.conditionPhotoUrl != null
                          ? 'Ver constancia'
                          : 'Foto opcional en el detalle',
                    ),
                  ),
                ),
              ),
            const SizedBox(height: 6),
            GuideTarget(
              id: '$screen.preparation',
              available: _nextOrderStatus(order, warehouseOrders) != null,
              child: FilledButton(
                onPressed: onAction,
                child: Text(_primaryLabel(order, warehouseOrders)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SalesOrderDetailPage extends StatefulWidget {
  const _SalesOrderDetailPage({
    required this.order,
    required this.warehouseOrders,
    required this.service,
    required this.onStatus,
    required this.onReject,
    required this.onValidate,
  });
  final MarketplaceOrderModel order;
  final bool warehouseOrders;
  final MarketplaceService service;
  final Future<void> Function(MarketplaceOrderModel, String) onStatus;
  final Future<void> Function(MarketplaceOrderModel) onReject;
  final Future<void> Function(MarketplaceOrderModel) onValidate;
  @override
  State<_SalesOrderDetailPage> createState() => _SalesOrderDetailPageState();
}

class _SalesOrderDetailPageState extends State<_SalesOrderDetailPage> {
  late MarketplaceOrderModel order;
  bool busy = false;
  String? error;
  @override
  void initState() {
    super.initState();
    order = widget.order;
    Future.microtask(_refresh);
  }

  Future<void> _refresh() => _run(() async {});
  Future<void> _run(Future<void> Function() action) async {
    if (busy) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await action();
      final updated = await widget.service.getWorkOrder(order.id);
      if (mounted) setState(() => order = updated);
    } catch (e) {
      if (mounted) setState(() => error = userFacingError(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final next = _nextOrderStatus(order, widget.warehouseOrders);
    final canValidate = _canValidateOrder(order, widget.warehouseOrders);
    final canReject =
        !widget.warehouseOrders && ['paid', 'preparing'].contains(order.status);
    return PopScope(
      canPop: !busy,
      child: Scaffold(
        backgroundColor: AppColors.background,
        appBar: CustomAppBar(
          title: 'Pedido #${order.id}',
          subtitle: _salesStatusLabel(order.status),
          actions: [
            IconButton(
              tooltip: 'Actualizar pedido',
              onPressed: busy ? null : _refresh,
              icon: const Icon(Icons.refresh),
            ),
          ],
        ),
        body: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Qué sigue',
                      style: TextStyle(fontWeight: FontWeight.w800),
                    ),
                    const SizedBox(height: 8),
                    Text(_orderTask(order, widget.warehouseOrders)),
                  ],
                ),
              ),
            ),
            if (error != null)
              Text(error!, style: const TextStyle(color: AppColors.error)),
            _SalesOrderInfo(
              order: order,
              warehouseOrders: widget.warehouseOrders,
            ),
            FlowTimelinePanel(
              steps: FlowTimelineHelper.marketplaceOrder(order),
              title: 'Seguimiento del pedido',
            ),
            const SizedBox(height: 16),
            Text('Pagado por el comprador: ${order.totalTinkus} Tinkus'),
            Text(
              'Cargo de almacén: ${order.warehouseDeliveryFeeTinkus} Tinkus',
            ),
            Text(
              '${order.settledAt == null ? 'Venta por acreditar' : 'Venta acreditada'}: ${order.sellerAmountTinkus} Tinkus',
            ),
            if (order.settledAt != null)
              Text(
                'Liquidación: ${DateFormat('dd/MM/yyyy HH:mm').format(order.settledAt!.toLocal())}',
              ),
            if (canValidate && order.conditionPhotoUrl == null)
              OutlinedButton.icon(
                onPressed: busy
                    ? null
                    : () => _run(
                        () => widget.onStatus(order, 'ready_for_pickup'),
                      ),
                icon: const Icon(Icons.add_a_photo_outlined),
                label: const Text('Agregar foto opcional antes del retiro'),
              ),
            if (canReject)
              TextButton.icon(
                onPressed: busy
                    ? null
                    : () => _run(() => widget.onReject(order)),
                icon: const Icon(Icons.cancel_outlined),
                label: const Text('No puedo completar el pedido'),
              ),
          ],
        ),
        bottomNavigationBar: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (busy) const AppLoader(fullscreen: false, compact: true),
                if (next != null || canValidate)
                  FilledButton(
                    onPressed: busy
                        ? null
                        : () => _run(
                            () => next != null
                                ? widget.onStatus(order, next)
                                : widget.onValidate(order),
                          ),
                    child: Text(_primaryLabel(order, widget.warehouseOrders)),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
