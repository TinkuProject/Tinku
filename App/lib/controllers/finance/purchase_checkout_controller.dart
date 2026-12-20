import 'package:flutter/foundation.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/enums.dart';
import '../../models/payment_model.dart';
import '../../services/checkout_attempt_store.dart';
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
  final Map<String, CommercialTerms> _quotes = {};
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
        'La oferta cambió. Vuelve a abrir esta pantalla y revisa las condiciones. Si ya transferiste, consulta tu historial antes de repetir el pago.',
      );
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
        currency: currency,
      );
      final user = await paymentService.authService.getCurrentUser();
      if (user == null) throw Exception('Inicia sesi?n para continuar.');
      await CheckoutAttemptStore.prepare(user.id, terms, gateway, proof);
      _completed = await CheckoutAttemptStore.resume(
        user.id,
        paymentService,
        stripePaymentService,
      );
      return _completed!;
    } finally {
      saving = false;
      notifyListeners();
    }
  }
}
