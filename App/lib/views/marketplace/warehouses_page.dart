import '../../widgets/guides/guide_widgets.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../components/utils.dart';
import '../../controllers/business/location_controller.dart';
import '../../controllers/marketplace/warehouse_controller.dart';
import '../../core/enums.dart';
import '../../helpers/flow_timeline_helper.dart';
import '../../helpers/error_message_helper.dart';
import '../../models/business_model.dart';
import '../../models/product_model.dart';
import '../../models/warehouse_model.dart';
import '../../providers/user_provider.dart';
import '../../services/business_service.dart';
import '../../services/product_service.dart';
import '../../services/system_config_service.dart';
import '../../services/warehouse_service.dart';
import '../../services/marketplace_service.dart';
import 'marketplace_sales_orders_page.dart';
import '../../ui/themes/colors.dart';
import '../../widgets/common/loaders/app_loader.dart';
import '../../widgets/common/flow_timeline.dart';
import '../../widgets/common/app_tabs.dart';
import '../../widgets/common/navigation/custom_app_bar.dart';
import '../../widgets/shared/location/location_picker_section.dart';

part '../../widgets/marketplace/warehouses/warehouse_overview_widgets.dart';
part '../../widgets/marketplace/warehouses/warehouse_location_widgets.dart';
part '../../widgets/marketplace/warehouses/warehouse_stock_widgets.dart';
part '../../widgets/marketplace/warehouses/warehouse_form_widgets.dart';
part '../../widgets/marketplace/warehouses/warehouse_workspace.dart';

enum WarehouseTask { receiving, sending, inventory, settings }

class WarehousesPage extends StatefulWidget {
  const WarehousesPage({
    super.key,
    this.businessId,
    this.productId,
    this.initialTask,
    this.returnAfterConfiguration = false,
  });
  final int? businessId;
  final int? productId;
  final WarehouseTask? initialTask;
  final bool returnAfterConfiguration;

  @override
  State<WarehousesPage> createState() => _WarehousesPageState();
}

class _WarehousesPageState extends State<WarehousesPage>
    with SingleTickerProviderStateMixin {
  late WarehouseController c;
  late final TabController _tabController;
  late SystemConfigService _systemConfigService;
  late ProductService _productService;
  double _warehouseCreateCost = 0;
  bool hasWarehouse = false;
  int pendingDeliveries = 0;
  bool summaryFailed = false;
  bool requestBusy = false;
  bool showRequestHistory = false;

  void toggleRequestHistory(bool value) =>
      setState(() => showRequestHistory = value);

  Future<void> reloadWorkspace() async {
    if (!mounted) return;
    final service = MarketplaceService(
      context.read<UserProvider>().authService,
    );
    await c.loadMine(admin: _isAdmin);
    if (!mounted) return;
    try {
      final summary = await service.getWarehouseWorkSummary();
      if (mounted) {
        setState(() {
          hasWarehouse = summary.hasWarehouse;
          pendingDeliveries = summary.pendingCount;
          summaryFailed = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => summaryFailed = true);
    }
  }

  Future<void> _initializeWorkspace() async {
    await reloadWorkspace();
    if (!mounted) return;
    c.selectedBusinessId = widget.businessId ?? 0;
    if (widget.initialTask == null) _tabController.index = hasWarehouse ? 0 : 1;
    if (widget.initialTask == WarehouseTask.settings &&
        widget.businessId != null) {
      final business = c.businesses
          .where(
            (b) =>
                b.id == widget.businessId &&
                b.validated &&
                b.status == BusinessStatus.active,
          )
          .firstOrNull;
      if (business != null) await _configureBusiness(business);
    }
    if (widget.initialTask == WarehouseTask.sending &&
        widget.productId != null) {
      await _requestWarehouseStock();
    }
  }

  bool get _isAdmin {
    final role = context.read<UserProvider>().user?.role;
    return role == UserRole.admin || role == UserRole.master;
  }

  @override
  void initState() {
    super.initState();
    _tabController = TabController(
      length: 4,
      vsync: this,
      initialIndex: widget.initialTask?.index ?? 0,
    );
    final auth = context.read<UserProvider>().authService;
    _systemConfigService = SystemConfigService(auth);
    _productService = ProductService(auth);
    c = WarehouseController(WarehouseService(auth), BusinessService(auth));
    Future.microtask(_initializeWorkspace);
  }

  @override
  void dispose() {
    _tabController.dispose();
    c.dispose();
    super.dispose();
  }

  Future<void> _createWarehouse() async {
    final isPartner =
        context.read<UserProvider>().user?.role == UserRole.partner;
    if (isPartner && _warehouseCreateCost <= 0) {
      try {
        _warehouseCreateCost = await _systemConfigService
            .getBusinessCreateCost();
      } catch (_) {
        _warehouseCreateCost = 0;
      }
    }

    if (!mounted) return;

    final result = await showDialog<_WarehouseFormData>(
      context: context,
      builder: (_) =>
          _WarehouseDialog(createCost: isPartner ? _warehouseCreateCost : null),
    );
    if (result == null) return;

    try {
      await c.createWarehouse(
        name: result.name,
        admin: _isAdmin,
        description: result.description,
        phone: result.phone,
        email: result.email,
        address: result.address,
        latitude: result.latitude,
        longitude: result.longitude,
      );
      showSnackbar(
        _isAdmin ? 'Almacén creado.' : 'Almacén enviado a revisión.',
      );
    } catch (_) {
      showSnackbar('No se pudo crear el almacén.', isError: true);
    }
  }

  Future<void> _configureBusiness(BusinessModel business) async {
    final current = await c.getFulfillment(business.id);
    if (!mounted) return;

    final saved = await showModalBottomSheet<bool>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      isDismissible: false,
      enableDrag: false,
      backgroundColor: AppColors.surface,
      builder: (_) => _FulfillmentSheet(
        business: business,
        warehouses: c.allWarehouses,
        current: current,
        onSave:
            ({
              required pickupInStore,
              required warehouseDelivery,
              required warehouseIds,
              notes,
            }) async {
              await c.saveFulfillment(
                businessId: business.id,
                pickupInStore: pickupInStore,
                warehouseDelivery: warehouseDelivery,
                warehouseIds: warehouseIds,
                notes: notes,
              );
              if (mounted) {
                showSnackbar('Opciones de entrega actualizadas.');
              }
            },
      ),
    );
    if (mounted && saved == true && widget.returnAfterConfiguration) {
      Navigator.pop(context);
    }
  }

  Future<void> _showInventory(WarehouseModel warehouse) async {
    if (!_canManageWarehouse(warehouse)) {
      showSnackbar(
        'Solo el dueño del almacén puede ver su inventario.',
        isError: true,
      );
      return;
    }

    await c.loadInventory(warehouse.id);
    if (!mounted) return;

    showModalBottomSheet(
      context: context,
      showDragHandle: true,
      backgroundColor: AppColors.surface,
      builder: (_) => _InventorySheet(
        warehouse: warehouse,
        inventory: c.inventory,
        locations: c.locations,
        onAssignLocation: (item, locationId) async {
          await c.setInventoryLocation(
            warehouseId: warehouse.id,
            item: item,
            locationId: locationId,
          );
          if (mounted) showSnackbar('Ubicación actualizada.');
        },
      ),
    );
  }

  Future<void> _showLocations(WarehouseModel warehouse) async {
    if (!_canManageWarehouse(warehouse)) {
      showSnackbar(
        'Solo el dueño del almacén puede gestionar ubicaciones.',
        isError: true,
      );
      return;
    }

    await c.loadLocations(warehouse.id);
    if (!mounted) return;

    showModalBottomSheet(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      builder: (_) => _LocationsSheet(
        warehouse: warehouse,
        locations: c.locations,
        onSave:
            ({
              location,
              parentId,
              required name,
              required code,
              description,
              required sortOrder,
            }) async {
              await c.saveLocation(
                warehouseId: warehouse.id,
                location: location,
                parentId: parentId,
                name: name,
                code: code,
                description: description,
                sortOrder: sortOrder,
              );
              if (mounted) showSnackbar('Ubicación guardada.');
              return c.locations;
            },
        onArchive: (location) async {
          await c.archiveLocation(
            warehouseId: warehouse.id,
            location: location,
          );
          if (mounted) showSnackbar('Ubicación desactivada.');
        },
      ),
    );
  }

  Future<void> _requestWarehouseStock() async {
    if (requestBusy) return;
    requestBusy = true;
    try {
      final products = await _productService.getMine();
      if (!mounted) return;

      final saved = await showModalBottomSheet<bool>(
        context: context,
        showDragHandle: true,
        isScrollControlled: true,
        isDismissible: false,
        enableDrag: false,
        backgroundColor: AppColors.surface,
        builder: (_) => _StockRequestSheet(
          initialBusinessId:
              widget.businessId ??
              (c.selectedBusinessId == 0 ? null : c.selectedBusinessId),
          initialProductId: widget.productId,
          onSubmit: (result) => c.createStockRequest(
            businessId: result.businessId,
            warehouseId: result.warehouseId,
            productId: result.productId,
            quantity: result.quantity,
            notes: result.notes,
            admin: _isAdmin,
          ),
          businesses: c.businesses
              .where(
                (business) =>
                    business.validated &&
                    business.status == BusinessStatus.active,
              )
              .toList(),
          warehouses: c.allWarehouses,
          products: products,
        ),
      );
      if (mounted && saved == true) {
        showSnackbar('Solicitud enviada al almacén.');
      }
    } catch (_) {
      if (!mounted) return;
      showSnackbar('No se pudo enviar la solicitud.', isError: true);
    } finally {
      requestBusy = false;
    }
  }

  Future<void> _approveStockRequest(WarehouseStockRequestModel request) async {
    await c.loadLocations(request.warehouseId);
    if (!mounted) return;
    final locationId = await showDialog<int?>(
      context: context,
      barrierDismissible: false,
      builder: (_) =>
          _ApproveStockRequestDialog(request: request, locations: c.locations),
    );
    if (!mounted || locationId == -1) return;

    try {
      await c.approveStockRequest(
        request,
        admin: _isAdmin,
        locationId: locationId,
      );
      showSnackbar('Solicitud aprobada. Esperando envío del negocio.');
    } catch (_) {
      showSnackbar('No se pudo aprobar la solicitud.', isError: true);
    }
  }

  Future<void> _markStockRequestSent(WarehouseStockRequestModel request) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Marcar como enviado'),
        content: Text(
          'Confirmas que enviaste ${request.quantity} uds. de ${request.productName} a ${request.warehouseName}.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancelar'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Confirmar'),
          ),
        ],
      ),
    );
    if (ok != true) return;

    try {
      await c.markStockRequestSent(request, admin: _isAdmin);
      showSnackbar('Envío marcado. El almacén debe confirmar recepción.');
    } catch (_) {
      showSnackbar('No se pudo marcar como enviado.', isError: true);
    }
  }

  Future<void> _receiveStockRequest(WarehouseStockRequestModel request) async {
    await c.loadLocations(request.warehouseId);
    if (!mounted) return;
    final locationId = await showDialog<int?>(
      context: context,
      barrierDismissible: false,
      builder: (_) => _ApproveStockRequestDialog(
        request: request,
        locations: c.locations,
        title: 'Recibir productos',
        actionLabel: 'Recibir',
      ),
    );
    if (!mounted || locationId == -1) return;

    try {
      await c.receiveStockRequest(
        request,
        admin: _isAdmin,
        locationId: locationId,
      );
      showSnackbar('Productos recibidos. Inventario actualizado.');
    } catch (_) {
      showSnackbar('No se pudo recibir la solicitud.', isError: true);
    }
  }

  Future<void> _rejectStockRequest(WarehouseStockRequestModel request) async {
    final controller = TextEditingController();
    String? validationError;
    final message = await showDialog<String?>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: const Text('Rechazar solicitud'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Se rechazará el envío de ${request.productName}.'),
              const SizedBox(height: 12),
              TextField(
                controller: controller,
                maxLines: 3,
                decoration: InputDecoration(
                  labelText: 'Motivo del rechazo *',
                  errorText: validationError,
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancelar'),
            ),
            FilledButton(
              onPressed: () {
                final text = controller.text.trim();
                if (text.isEmpty) {
                  setDialogState(() {
                    validationError = 'Ingresa el motivo del rechazo';
                  });
                  return;
                }
                Navigator.pop(context, text);
              },
              child: const Text('Rechazar'),
            ),
          ],
        ),
      ),
    );
    controller.dispose();
    if (message == null) return;

    try {
      await c.rejectStockRequest(request, message: message, admin: _isAdmin);
      showSnackbar('Solicitud rechazada.');
    } catch (_) {
      showSnackbar('No se pudo rechazar la solicitud.', isError: true);
    }
  }

  Future<void> _approveWarehouse(WarehouseModel warehouse) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Aprobar almacén'),
        content: Text(
          'El almacén "${warehouse.name}" quedará visible como punto de retiro.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancelar'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Aprobar'),
          ),
        ],
      ),
    );
    if (ok != true) return;

    try {
      await c.approveWarehouse(warehouse);
      showSnackbar('Almacén aprobado.');
    } catch (_) {
      showSnackbar('No se pudo aprobar.', isError: true);
    }
  }

  Future<void> _rejectWarehouse(WarehouseModel warehouse) async {
    final controller = TextEditingController();
    String? validationError;
    final message = await showDialog<String?>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: const Text('Rechazar almacén'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                'El almacén "${warehouse.name}" dejará la lista de pendientes.',
              ),
              const SizedBox(height: 12),
              TextField(
                controller: controller,
                maxLines: 3,
                decoration: InputDecoration(
                  labelText: 'Motivo del rechazo *',
                  errorText: validationError,
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancelar'),
            ),
            FilledButton(
              onPressed: () {
                final text = controller.text.trim();
                if (text.isEmpty) {
                  setDialogState(() {
                    validationError = 'Ingresa el motivo del rechazo';
                  });
                  return;
                }
                Navigator.pop(context, text);
              },
              child: const Text('Rechazar'),
            ),
          ],
        ),
      ),
    );

    controller.dispose();
    if (message == null) return;

    try {
      await c.rejectWarehouse(warehouse, message: message);
      showSnackbar('Almacén rechazado.');
    } catch (_) {
      showSnackbar('No se pudo rechazar.', isError: true);
    }
  }

  bool _canManageWarehouse(WarehouseModel warehouse) {
    if (_isAdmin) return true;
    final userId = context.read<UserProvider>().user?.id;
    return userId != null && warehouse.ownerId == userId;
  }

  @override
  Widget build(BuildContext context) => _buildWarehouseWorkspace(this, context);
}
