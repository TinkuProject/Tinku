import 'dart:convert';
import 'dart:io';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:image_picker/image_picker.dart';
import 'package:path_provider/path_provider.dart';
import 'package:uuid/uuid.dart';
import '../core/enums.dart';
import '../models/payment_model.dart';
import 'creation_request.dart';
import 'auth_service.dart';
import 'payment_service.dart';
import 'stripe_payment_service.dart';

class CheckoutAttemptStore {
  static const _storage = FlutterSecureStorage();
  static bool _busy = false;
  static bool _preparing = false;
  static String _key(String userId) => 'checkout.pending.v1.$userId';

  static Future<Map<String, dynamic>?> read(String userId) async {
    final value = await _storage.read(key: _key(userId));
    return value == null
        ? null
        : Map<String, dynamic>.from(jsonDecode(value) as Map);
  }

  static Future<Map<String, dynamic>> prepare(
    String userId,
    CommercialTerms terms,
    bool gateway,
    XFile? proof,
  ) async {
    if (_preparing || _busy) {
      throw Exception('Hay un pago en curso. Espera a que finalice.');
    }
    _preparing = true;
    try {
      final existing = await read(userId);
      if (existing != null) {
        final saved = CommercialTerms.fromJson(
          Map<String, dynamic>.from(existing['terms'] as Map),
        );
        if (saved.type != terms.type ||
            saved.targetId != terms.targetId ||
            existing['gateway'] != gateway) {
          throw Exception(
            'Hay un intento pendiente de otra compra. Usa «Retomar pago pendiente» antes de iniciar otra.',
          );
        }
        return existing;
      }
      final requestId = const Uuid().v4();
      String? proofPath;
      if (!gateway) {
        if (proof == null) throw Exception('Debes subir tu comprobante.');
        final directory = await getApplicationSupportDirectory();
        final extension = proof.name.toLowerCase().endsWith('.pdf')
            ? 'pdf'
            : 'jpg';
        proofPath =
            '${directory.path}${Platform.pathSeparator}checkout-$requestId.$extension';
        await File(
          proofPath,
        ).writeAsBytes(await proof.readAsBytes(), flush: true);
      }
      final attempt = <String, dynamic>{
        'request_id': requestId,
        'user_id': userId,
        'gateway': gateway,
        'terms': terms.toJson(),
        'proof_path': proofPath,
      };
      // Persist before the first request; an uncertain result must keep this identity.
      await _storage.write(key: _key(userId), value: jsonEncode(attempt));
      return attempt;
    } finally {
      _preparing = false;
    }
  }

  static Future<void> clear(String userId, Map<String, dynamic> attempt) async {
    await _storage.delete(key: _key(userId));
    final path = attempt['proof_path'] as String?;
    if (path != null) {
      final directory = await getApplicationSupportDirectory();
      if (path.startsWith(
        '${directory.path}${Platform.pathSeparator}checkout-',
      )) {
        await File(path).delete().catchError((_) => File(path));
      }
    }
  }

  static Future<PaymentModel> resume(
    String userId,
    PaymentService payments,
    StripePaymentService stripe,
  ) async {
    if (_busy) throw Exception('Hay un pago en curso. Espera a que finalice.');
    _busy = true;
    Map<String, dynamic>? attempt;
    try {
      final current = await payments.authService.getCurrentUser();
      if (current?.id != userId) {
        throw Exception('Inicia sesión con la cuenta que inició este pago.');
      }
      attempt = await read(userId);
      if (attempt == null) throw Exception('No hay un intento pendiente.');
      final key = attempt['request_id'] as String;
      final known = await payments.recoverAttempt(key);
      if (known != null) {
        if (known.method != PaymentMethod.gateway ||
            known.status != PaymentStatus.pending) {
          await clear(userId, attempt);
          if ([
            PaymentStatus.cancelled,
            PaymentStatus.expired,
            PaymentStatus.failed,
            PaymentStatus.rejected,
          ].contains(known.status)) {
            throw Exception(
              'El intento anterior está cerrado. Puedes iniciar otra compra.',
            );
          }
          return known;
        }
      }
      final terms = CommercialTerms.fromJson(
        Map<String, dynamic>.from(attempt['terms'] as Map),
      );
      final PaymentModel payment;
      if (attempt['gateway'] == true) {
        final result = await stripe.pay(
          type: terms.type,
          targetId: terms.targetId,
          checkoutUserId: userId,
          merchantDisplayName: 'Tinku',
          clientRequestId: key,
          expectedTerms: terms,
        );
        payment = result.payment;
      } else {
        final path = attempt['proof_path'] as String?;
        if (path == null || !await File(path).exists()) {
          throw Exception(
            'No se encontró el comprobante guardado. Revisa el historial antes de repetir el pago.',
          );
        }
        payment = await payments.createPaymentWithProof(
          CreatePaymentModel(
            amount: terms.amount,
            method: PaymentMethod.qr,
            type: terms.type,
            expectedTerms: terms,
          ),
          proof: XFile(path),
          creation: CreationRequest(requestKey: key),
          targetId: terms.targetId,
          checkoutUserId: userId,
        );
      }
      await clear(userId, attempt);
      return payment;
    } on ApiException catch (error) {
      // A definitive rejection can retire the draft only after confirming that
      // no payment committed under its identity. Network failures keep it.
      if (attempt != null && [400, 409, 413, 422].contains(error.statusCode)) {
        final known = await payments.recoverAttempt(
          attempt['request_id'] as String,
        );
        if (known == null) await clear(userId, attempt);
      }
      rethrow;
    } on StripeCheckoutClosed {
      if (attempt != null) await clear(userId, attempt);
      rethrow;
    } finally {
      _busy = false;
    }
  }
}
