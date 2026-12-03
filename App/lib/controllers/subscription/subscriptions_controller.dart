import '../finance/purchase_checkout_controller.dart';
import 'dart:io';

import 'package:image_picker/image_picker.dart';

import '../../core/enums.dart';
import '../../models/subscription_plan_model.dart';
import '../../models/user_model.dart';
import '../../services/media_service.dart';
import '../../services/subscription_plan_service.dart';

class SubscriptionsController extends PurchaseCheckoutController {
  SubscriptionsController({
    required this.planService,
    required super.paymentService,
    required this.mediaService,
    required super.stripePaymentService,
  });

  final SubscriptionPlanService planService;
  final MediaService mediaService;

  bool loading = false;

  List<SubscriptionPlanModel> plans = [];
  List<SubscriptionPlanModel> visiblePlans = [];

  String? selectedPlanId;
  File? receiptFile;

  final Map<String, String?> _qrCache = {};

  SubscriptionPlanModel? get selectedPlan {
    if (selectedPlanId == null) return null;

    for (final plan in visiblePlans) {
      if (plan.id.toString() == selectedPlanId) return plan;
    }
    return null;
  }

  String? get selectedQrUrl {
    final plan = selectedPlan;
    if (plan == null) return null;
    return _qrCache[plan.id.toString()];
  }

  bool get canSubmit => selectedPlan != null && receiptFile != null && !saving;
  bool get canPayWithStripe => selectedPlan != null && !saving;

  Future<void> loadPlans() async {
    loading = true;
    notifyListeners();

    try {
      plans = await planService.getAll();
      _qrCache.clear();

      plans.sort((a, b) {
        if (_isAnniversary(a) != _isAnniversary(b)) {
          return _isAnniversary(a) ? -1 : 1;
        }
        return a.price.compareTo(b.price);
      });

      await Future.wait(
        plans.map((plan) async {
          try {
            final mediaList = await mediaService.getByEntity(
              entityId: plan.id.toString(),
              entityType: MediaEntityType.subscription,
            );

            _qrCache[plan.id.toString()] = mediaList.isNotEmpty
                ? mediaList.first.url
                : null;
          } catch (_) {
            _qrCache[plan.id.toString()] = null;
          }
        }),
      );

      visiblePlans = List<SubscriptionPlanModel>.from(plans);

      selectedPlanId = visiblePlans.isNotEmpty
          ? visiblePlans.first.id.toString()
          : null;
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> selectPlan(String planId) async {
    if (saving) return;
    if (selectedPlanId == planId) return;
    selectedPlanId = planId;
    notifyListeners();
  }

  void setReceiptFile(File? file) {
    receiptFile = file;
    notifyListeners();
  }

  void clearReceipt() {
    receiptFile = null;
    notifyListeners();
  }

  Future<void> buy(UserModel user) => _purchase(false);

  Future<void> payWithStripe() => _purchase(true);

  Future<void> _purchase(bool gateway) async {
    final item = selectedPlan;
    if (item == null) throw Exception('Selecciona una oferta para continuar.');
    await purchase(
      type: PaymentType.subscription,
      targetId: item.id,
      displayedAmount: item.price,
      displayedTinkus: item.includedTinku,
      displayedMonths: item.durationMonths,
      currency: item.currency,
      proof: receiptFile == null ? null : XFile(receiptFile!.path),
      gateway: gateway,
    );
  }

  bool _isAnniversary(SubscriptionPlanModel plan) {
    return plan.name.toLowerCase().contains('aniversario');
  }
}
