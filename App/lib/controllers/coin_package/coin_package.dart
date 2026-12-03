import '../finance/purchase_checkout_controller.dart';
import 'dart:io';

import 'package:image_picker/image_picker.dart';

import '../../core/enums.dart';
import '../../models/coin_package_model.dart';
import '../../models/user_model.dart';
import '../../services/coin_package_service.dart';
import '../../services/media_service.dart';

class BuyCoinsController extends PurchaseCheckoutController {
  final CoinPackageService coinPackageService;
  final MediaService mediaService;

  BuyCoinsController({
    required this.coinPackageService,
    required super.paymentService,
    required this.mediaService,
    required super.stripePaymentService,
  });

  bool loading = false;

  List<CoinPackageModel> packs = [];
  List<CoinPackageModel> visiblePacks = [];
  CoinPackageModel? selectedPack;
  File? receiptFile;

  final Map<int, String?> _qrCache = {};

  String? get selectedQrUrl {
    final pack = selectedPack;
    if (pack == null) return null;
    return _qrCache[pack.id];
  }

  bool get canSubmit => selectedPack != null && receiptFile != null && !saving;
  bool get canPayWithStripe => selectedPack != null && !saving;

  Future<void> loadPackages() async {
    loading = true;
    notifyListeners();

    try {
      packs = await coinPackageService.getAll();
      _qrCache.clear();

      await Future.wait(
        packs.map((pack) async {
          try {
            final mediaList = await mediaService.getByEntity(
              entityId: pack.id.toString(),
              entityType: MediaEntityType.coin_package,
            );

            _qrCache[pack.id] =
                mediaList.isNotEmpty ? mediaList.first.url : null;
          } catch (_) {
            _qrCache[pack.id] = null;
          }
        }),
      );

      visiblePacks = List<CoinPackageModel>.from(packs);

      selectedPack = visiblePacks.isNotEmpty ? visiblePacks.first : null;
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> selectPack(CoinPackageModel pack) async {
    if (saving) return;
    if (selectedPack?.id == pack.id) return;
    selectedPack = pack;
    notifyListeners();
  }

  void setReceiptFile(File? file) {
    receiptFile = file;
    notifyListeners();
  }

  // =========================
  // RECEIPT
  // =========================

  void clearReceipt() {
    receiptFile = null;
    notifyListeners();
  }

  // =========================
  // BUY
  // =========================

  Future<void> confirmAndBuy(UserModel user) => _purchase(false);

  Future<void> payWithStripe() => _purchase(true);

  Future<void> _purchase(bool gateway) async {
    final item = selectedPack;
    if (item == null) throw Exception('Selecciona una oferta para continuar.');
    await purchase(
        type: PaymentType.coin_purchase,
        targetId: item.id,
        displayedAmount: item.cashAmount,
        displayedTinkus: item.tinkusAmount,
        proof: receiptFile == null ? null : XFile(receiptFile!.path),
        gateway: gateway);
  }
}
