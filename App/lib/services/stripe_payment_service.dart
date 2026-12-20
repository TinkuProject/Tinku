import 'dart:convert';

import 'package:flutter_stripe/flutter_stripe.dart';

import '../config/config.dart';
import '../core/enums.dart';
import '../models/payment_model.dart';
import 'auth_service.dart';
import 'base_service.dart';

class StripePaymentResult {
  final PaymentModel payment;
  final String paymentIntentId;
  StripePaymentResult({required this.payment, required this.paymentIntentId});
  int get paymentId => payment.id;
  double get amount => payment.amount;
  String get currency => payment.currency;
}

class StripeCheckoutClosed implements Exception {
  const StripeCheckoutClosed();
  @override
  String toString() =>
      'El pago fue cerrado. Revisa tu historial antes de iniciar otra compra.';
}

class StripePaymentService extends BaseService<PaymentModel> {
  StripePaymentService(AuthService authService) : super('stripe', authService);
  @override
  PaymentModel fromJson(Map<String, dynamic> json) =>
      PaymentModel.fromJson(json);
  @override
  Map<String, dynamic> toJson(PaymentModel model) => model.toJson();

  Future<StripePaymentResult> pay({
    required PaymentType type,
    int? targetId,
    required String merchantDisplayName,
    required String clientRequestId,
    required CommercialTerms expectedTerms,
    String? checkoutUserId,
  }) async {
    if (Config.stripePublishableKey.isEmpty) {
      throw Exception('Stripe no está configurado en esta versión de la app.');
    }
    final response = await request(
      () async => client.post(
        Uri.parse('$baseUrl/$endpoint/payment-intents'),
        headers: await headers(),
        body: jsonEncode({
          'type': type.name,
          if (checkoutUserId != null) 'checkout_user_id': checkoutUserId,
          'clientRequestId': clientRequestId,
          if (targetId != null) 'targetId': targetId,
          'expected_terms': expectedTerms.toJson(),
        }),
      ),
    );
    final intent = jsonDecode(response.body) as Map<String, dynamic>;
    final payment = fromJson(
      Map<String, dynamic>.from(intent['payment'] as Map),
    );
    if (![
      PaymentStatus.pending,
      PaymentStatus.approved,
    ].contains(payment.status)) {
      throw const StripeCheckoutClosed();
    }
    final intentId = intent['paymentIntentId'] as String;
    if (payment.status == PaymentStatus.approved ||
        intent['providerStatus'] == 'succeeded') {
      return StripePaymentResult(payment: payment, paymentIntentId: intentId);
    }
    if (payment.status != PaymentStatus.pending ||
        intent['providerStatus'] == 'canceled') {
      throw const StripeCheckoutClosed();
    }
    final secret = intent['clientSecret'];
    if (secret is! String || secret.isEmpty) {
      throw Exception('No se pudo iniciar el pago.');
    }
    await Stripe.instance.initPaymentSheet(
      paymentSheetParameters: SetupPaymentSheetParameters(
        paymentIntentClientSecret: secret,
        merchantDisplayName: merchantDisplayName,
        billingDetails: const BillingDetails(
          address: Address(
            city: null,
            country: 'BO',
            line1: null,
            line2: null,
            postalCode: null,
            state: null,
          ),
        ),
      ),
    );
    try {
      await Stripe.instance.presentPaymentSheet();
    } on StripeException catch (error) {
      if (!error.error.code.toString().contains('Canceled')) rethrow;
      // Keep the purchase identity until API confirms its final state.
      final cancellation = await request(
        () async => client.post(
          Uri.parse('$baseUrl/$endpoint/payment-intents/$intentId/cancel'),
          headers: await headers(),
        ),
      );
      final data = jsonDecode(cancellation.body) as Map<String, dynamic>;
      final current = fromJson(
        Map<String, dynamic>.from(data['payment'] as Map),
      );
      if (current.status == PaymentStatus.approved) {
        return StripePaymentResult(payment: current, paymentIntentId: intentId);
      }
      if (current.status != PaymentStatus.pending) {
        throw const StripeCheckoutClosed();
      }
      throw Exception(
        'El pago sigue pendiente. Revisa tu historial antes de reintentar.',
      );
    }
    // The webhook owns approval; a successful sheet does not imply credited benefits.
    return StripePaymentResult(payment: payment, paymentIntentId: intentId);
  }
}
