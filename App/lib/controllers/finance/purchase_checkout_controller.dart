import 'package:flutter/foundation.dart';
import 'package:image_picker/image_picker.dart';
import 'package:uuid/uuid.dart';

import '../../core/enums.dart';
import '../../models/payment_model.dart';
import '../../services/creation_request.dart';
import '../../services/payment_service.dart';
import '../../services/stripe_payment_service.dart';

/// All purchase screens use the same conditions, retry identity and busy guard.
class PurchaseCheckoutController extends ChangeNotifier {
  PurchaseCheckoutController({
    required this.paymentService,
    required this.stripePaymentService,
  });

  final PaymentService paymentService;
  final StripePaymentService stripePaymentService;
  final _creation = CreationRequest();
  final Map<String, CommercialTerms> _quotes = {};
  final Map<String, String> _gatewayKeys = {};
  bool saving = false;
  bool _disposed = false;
  PaymentModel? _completed;

  @override
  void notifyListeners() {
    if (!_disposed) super.notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }

  Future<CommercialTerms> _conditions({
    required PaymentType type,
    int? targetId,
    required double displayedAmount,
    int? displayedTinkus,
    int? displayedMonths,
    String currency = 'BOB',
  }) async {
    final key = '${type.name}:$targetId';
    final terms =
        _quotes[key] ?? await paymentService.quote(type, targetId: targetId);
    if (terms.type != type ||
        terms.targetId != targetId ||
        terms.amountMinor != (displayedAmount * 100).round() ||
        terms.currency != currency ||
        (displayedTinkus != null && terms.tinkus != displayedTinkus) ||
        (displayedMonths != null && terms.durationMonths != displayedMonths)) {
      throw Exception(
          'La oferta cambió. Vuelve a abrir esta pantalla y revisa las condiciones. Si ya transferiste, consulta tu historial antes de repetir el pago.');
    }
    // A retry must send identical terms, including captured_at, to preserve the
    // multipart idempotency key after a lost response.
    _quotes[key] = terms;
    return terms;
  }

  Future<PaymentModel> purchase({
    required PaymentType type,
    int? targetId,
    required double displayedAmount,
    int? displayedTinkus,
    int? displayedMonths,
    String currency = 'BOB',
    XFile? proof,
    bool gateway = false,
  }) async {
    if (saving) throw Exception('Hay un pago en curso. Espera a que finalice.');
    if (_completed != null) return _completed!;
    if (!gateway && proof == null) {
      throw Exception('Debes subir tu comprobante.');
    }
    saving = true;
    notifyListeners();
    try {
      final terms = await _conditions(
          type: type,
          targetId: targetId,
          displayedAmount: displayedAmount,
          displayedTinkus: displayedTinkus,
          displayedMonths: displayedMonths,
          currency: currency);
      if (gateway) {
        final key = '${type.name}:$targetId';
        final requestId =
            _gatewayKeys.putIfAbsent(key, () => const Uuid().v4());
        try {
          final result = await stripePaymentService.pay(
              type: type,
              targetId: targetId,
              merchantDisplayName: 'Tinku',
              clientRequestId: requestId,
              expectedTerms: terms);
          _completed = result.payment;
        } on StripeCheckoutClosed {
          // Only a server-confirmed closure permits a new purchase identity.
          _gatewayKeys.remove(key);
          rethrow;
        }
      } else {
        _completed = await paymentService.createPaymentWithProof(
            CreatePaymentModel(
                amount: terms.amount,
                method: PaymentMethod.qr,
                type: type,
                expectedTerms: terms),
            proof: proof!,
            creation: _creation,
            targetId: targetId);
      }
      return _completed!;
    } finally {
      saving = false;
      notifyListeners();
    }
  }
}
