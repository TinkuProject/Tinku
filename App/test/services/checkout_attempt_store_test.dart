import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tinkuapp/core/enums.dart';
import 'package:tinkuapp/models/payment_model.dart';
import 'package:tinkuapp/models/user_model.dart';
import 'package:tinkuapp/services/auth_service.dart';
import 'package:tinkuapp/services/checkout_attempt_store.dart';
import 'package:tinkuapp/services/payment_service.dart';
import 'package:tinkuapp/services/stripe_payment_service.dart';

class _Auth extends AuthService {
  String id = 'buyer';
  @override
  Future<UserModel?> getCurrentUser() async => UserModel(
    id: id,
    username: 'buyer',
    email: 'buyer@test.invalid',
    role: UserRole.user,
    status: UserStatus.active,
    createdAt: DateTime.utc(2026),
  );
}

class _Payments extends PaymentService {
  _Payments(super.authService);
  PaymentModel? known;
  bool unavailable = false;
  @override
  Future<PaymentModel?> recoverAttempt(String key) async {
    if (unavailable) throw ApiException(503, 'Network unavailable');
    return known;
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const terms = CommercialTerms(
    version: 1,
    type: PaymentType.coin_purchase,
    targetId: 1,
    label: 'Coins',
    currency: 'BOB',
    amountMinor: 1000,
    tinkus: 10,
    durationMonths: null,
    capturedAt: '2026-12-17T00:00:00Z',
    source: 'catalogue',
  );
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));
  test(
    'a fresh store read restores the same identity and captured conditions',
    () async {
      final first = await CheckoutAttemptStore.prepare(
        'buyer',
        terms,
        true,
        null,
      );
      final restored = await CheckoutAttemptStore.read('buyer');
      expect(restored!['request_id'], first['request_id']);
      expect(restored['terms'], terms.toJson());
      expect(await CheckoutAttemptStore.read('other-account'), isNull);
      final retry = await CheckoutAttemptStore.prepare(
        'buyer',
        terms,
        true,
        null,
      );
      expect(retry['request_id'], first['request_id']);
    },
  );
  test(
    'ambiguous recovery failure retains the attempt for another retry',
    () async {
      final auth = _Auth();
      final payments = _Payments(auth)..unavailable = true;
      final before = await CheckoutAttemptStore.prepare(
        'buyer',
        terms,
        true,
        null,
      );
      await expectLater(
        CheckoutAttemptStore.resume(
          'buyer',
          payments,
          StripePaymentService(auth),
        ),
        throwsA(isA<ApiException>()),
      );
      expect(
        (await CheckoutAttemptStore.read('buyer'))!['request_id'],
        before['request_id'],
      );
    },
  );
  test(
    'a committed payment is recovered without opening a second checkout',
    () async {
      final auth = _Auth();
      final payments = _Payments(auth)
        ..known = PaymentModel(
          id: 42,
          userId: 'buyer',
          method: PaymentMethod.gateway,
          status: PaymentStatus.approved,
          amount: 10,
          currency: 'BOB',
          type: PaymentType.coin_purchase,
          createdAt: DateTime.utc(2026),
        );
      await CheckoutAttemptStore.prepare('buyer', terms, true, null);
      final result = await CheckoutAttemptStore.resume(
        'buyer',
        payments,
        StripePaymentService(auth),
      );
      expect(result.id, 42);
      expect(await CheckoutAttemptStore.read('buyer'), isNull);
    },
  );
  test(
    'account changes do not submit or delete the original account attempt',
    () async {
      final auth = _Auth()..id = 'another-account';
      await CheckoutAttemptStore.prepare('buyer', terms, true, null);
      await expectLater(
        CheckoutAttemptStore.resume(
          'buyer',
          _Payments(auth),
          StripePaymentService(auth),
        ),
        throwsException,
      );
      expect(await CheckoutAttemptStore.read('buyer'), isNotNull);
    },
  );
}
