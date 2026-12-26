part of '../../../views/marketplace/warehouses_page.dart';

Widget _buildWarehouseWorkspace(
  _WarehousesPageState state,
  BuildContext context,
) {
  return Scaffold(
    backgroundColor: AppColors.background,
    appBar: CustomAppBar(
      guideScreen: 'warehouses',
      title: 'Almacenes',
      subtitle: 'Recepción, envío y configuración',
      actions: [
        PopupMenuButton<String>(
          tooltip: 'Opciones de almacén',
          onSelected: (value) {
            if (value == 'create') state._createWarehouse();
            if (value == 'settings') {
              state._tabController.index = WarehouseTask.settings.index;
            }
          },
          itemBuilder: (_) => const [
            PopupMenuItem(value: 'create', child: Text('Crear almacén')),
            PopupMenuItem(value: 'settings', child: Text('Configurar retiros')),
          ],
        ),
      ],
    ),
    body: GuidePreparation(
      screen: 'warehouses',
      prepare: (step) async {
        state._tabController.index = switch (step.target) {
          'requests' => WarehouseTask.receiving.index,
          'inventory' => WarehouseTask.inventory.index,
          'fulfillment' => WarehouseTask.settings.index,
          _ =>
            state.hasWarehouse
                ? WarehouseTask.receiving.index
                : WarehouseTask.sending.index,
        };
        await Future<void>.delayed(const Duration(milliseconds: 150));
      },
      child: GuideTarget(
        id: 'warehouses.content',
        child: AnimatedBuilder(
          animation: state.c,
          builder: (context, _) => Stack(
            children: [
              Column(
                children: [
                  if (state.hasWarehouse)
                    GuideTarget(
                      id: 'warehouses.pickup',
                      child: ListTile(
                        leading: const Icon(Icons.local_shipping_outlined),
                        title: const Text('Entregas a compradores'),
                        subtitle: Text(
                          '${state.pendingDeliveries} pedidos por atender',
                        ),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: () async {
                          await Navigator.of(context).push(
                            MaterialPageRoute<void>(
                              builder: (_) => const MarketplaceSalesOrdersPage(
                                warehouseOrders: true,
                              ),
                            ),
                          );
                          if (state.mounted) await state.reloadWorkspace();
                        },
                      ),
                    ),
                  if (state.summaryFailed)
                    TextButton(
                      onPressed: state.reloadWorkspace,
                      child: const Text('Reintentar consulta de entregas'),
                    ),
                  Expanded(
                    child: AppTabs(
                      controller: state._tabController,
                      tabs: const [
                        'Recepciones',
                        'Envíos',
                        'Almacenes',
                        'Ajustes',
                      ],
                      children: [
                        _warehouseRequestList(state, received: true),
                        _warehouseRequestList(state, received: false),
                        _warehouseInventoryList(state),
                        _warehouseSettingsList(state),
                      ],
                    ),
                  ),
                ],
              ),
              if (state.c.loading || state.c.saving)
                const AppLoader(message: 'Actualizando almacenes...'),
            ],
          ),
        ),
      ),
    ),
  );
}

Widget _warehouseRequestList(
  _WarehousesPageState state, {
  required bool received,
}) {
  final all = received ? state.c.receivedRequests : state.c.sentRequests;
  final requests = all.where((r) {
    final closed = ['received', 'rejected', 'cancelled'].contains(r.status);
    return closed == state.showRequestHistory &&
        (received ||
            state.widget.businessId == null ||
            r.businessId == state.widget.businessId);
  }).toList();
  requests.sort((a, b) {
    int priority(WarehouseStockRequestModel r) => received
        ? (r.status == 'pending' || r.status == 'sent' ? 0 : 1)
        : (r.status == 'approved' ? 0 : 1);
    final p = priority(a).compareTo(priority(b));
    return p != 0 ? p : b.createdAt.compareTo(a.createdAt);
  });
  return AppLoader.refreshable(
    onRefresh: state.reloadWorkspace,
    child: ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
      children: [
        if (!received && state.c.businesses.isNotEmpty)
          FilledButton.icon(
            onPressed: state._requestWarehouseStock,
            icon: const Icon(Icons.outbox_outlined),
            label: const Text('Enviar productos al almacén'),
          ),
        Wrap(
          spacing: 8,
          children: [
            ChoiceChip(
              label: const Text('Pendientes'),
              selected: !state.showRequestHistory,
              onSelected: (_) => state.toggleRequestHistory(false),
            ),
            ChoiceChip(
              label: const Text('Historial'),
              selected: state.showRequestHistory,
              onSelected: (_) => state.toggleRequestHistory(true),
            ),
          ],
        ),
        if (received)
          const GuideTarget(
            id: 'warehouses.requests',
            child: _SectionTitle('Recepción de stock'),
          ),
        if (state.c.error != null)
          Text(state.c.error!, style: const TextStyle(color: AppColors.error)),
        if (requests.isEmpty && !state.c.loading)
          _InlineEmpty(
            icon: received ? Icons.inbox_outlined : Icons.outbox_outlined,
            title: 'No hay solicitudes en esta sección',
            subtitle: received
                ? 'Aquí aceptas el envío y confirmas la recepción cuando llegue el producto.'
                : 'Aquí sigues la aprobación, marcas el envío y consultas cuándo fue recibido.',
          ),
        ...requests.map(
          (request) => _StockRequestCard(
            request: request,
            received: received,
            onApprove: received && request.status == 'pending'
                ? () => state._approveStockRequest(request)
                : null,
            // Keep approval, shipment and receipt as distinct audited operations.
            onReceive: received && ['approved', 'sent'].contains(request.status)
                ? () => state._receiveStockRequest(request)
                : null,
            onReject: received && request.status == 'pending'
                ? () => state._rejectStockRequest(request)
                : null,
            onMarkSent: !received && request.status == 'approved'
                ? () => state._markStockRequestSent(request)
                : null,
          ),
        ),
      ],
    ),
  );
}

Widget _warehouseSettingsList(
  _WarehousesPageState state,
) => AppLoader.refreshable(
  onRefresh: state.reloadWorkspace,
  child: ListView(
    physics: const AlwaysScrollableScrollPhysics(),
    padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
    children: [
      const _SectionTitle('Opciones de retiro por negocio'),
      if (state.c.error != null)
        Text(state.c.error!, style: const TextStyle(color: AppColors.error)),
      ...state.c.visibleBusinesses.map((business) {
        final enabled =
            business.validated && business.status == BusinessStatus.active;
        return GuideTarget(
          id: 'warehouses.fulfillment',
          available: enabled,
          child: _BusinessFulfillmentCard(
            business: business,
            enabled: enabled,
            onTap: enabled ? () => state._configureBusiness(business) : null,
          ),
        );
      }),
      if (state.c.businesses.isEmpty && !state.c.loading)
        const _InlineEmpty(
          icon: Icons.storefront_outlined,
          title: 'No hay negocios para configurar',
          subtitle:
              'Las modalidades de retiro se configuran para negocios propios aprobados.',
        ),
    ],
  ),
);

Widget _warehouseInventoryList(
  _WarehousesPageState state,
) => AppLoader.refreshable(
  onRefresh: state.reloadWorkspace,
  child: ListView(
    physics: const AlwaysScrollableScrollPhysics(),
    padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
    children: [
      Text(
        state._isAdmin ? 'Almacenes registrados' : 'Tus almacenes',
        style: const TextStyle(fontWeight: FontWeight.w800),
      ),
      if (state.c.error != null)
        Text(state.c.error!, style: const TextStyle(color: AppColors.error)),
      if (state.c.warehouses.isEmpty && !state.c.loading)
        const _InlineEmpty(
          icon: Icons.warehouse_outlined,
          title: 'Sin almacenes registrados',
          subtitle: 'Puedes enviar stock a un almacén habilitado desde Envíos.',
        ),
      ...state.c.warehouses.map(
        (warehouse) => _WarehouseCard(
          warehouse: warehouse,
          isAdmin: state._isAdmin,
          canManage: state._canManageWarehouse(warehouse),
          onInventory: () => state._showInventory(warehouse),
          onLocations: () => state._showLocations(warehouse),
          onApprove: () => state._approveWarehouse(warehouse),
          onReject: () => state._rejectWarehouse(warehouse),
        ),
      ),
    ],
  ),
);
