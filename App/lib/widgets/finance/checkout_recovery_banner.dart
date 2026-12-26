import 'package:flutter/material.dart';
import '../common/loaders/app_loader.dart';
import 'package:provider/provider.dart';
import '../../providers/user_provider.dart';
import '../../services/checkout_attempt_store.dart';
import '../../services/payment_service.dart';
import '../../services/stripe_payment_service.dart';
import '../../helpers/error_message_helper.dart';

class CheckoutRecoveryBanner extends StatefulWidget {
  const CheckoutRecoveryBanner({super.key});
  @override
  State<CheckoutRecoveryBanner> createState() => _CheckoutRecoveryBannerState();
}

class _CheckoutRecoveryBannerState extends State<CheckoutRecoveryBanner> {
  bool pending = false;
  bool busy = false;
  @override
  void initState() {
    super.initState();
    refresh();
  }

  Future<void> refresh() async {
    final id = context.read<UserProvider>().user?.id;
    try {
      final value = id != null && await CheckoutAttemptStore.read(id) != null;
      if (mounted) setState(() => pending = value);
    } catch (_) {
      // Purchase preparation also checks storage and will block an unsafe retry.
      if (mounted) setState(() => pending = false);
    }
  }

  Future<void> resume() async {
    final provider = context.read<UserProvider>();
    final id = provider.user?.id;
    if (id == null) return;
    setState(() => busy = true);
    try {
      await CheckoutAttemptStore.resume(
        id,
        PaymentService(provider.authService),
        StripePaymentService(provider.authService),
      );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Pago recuperado. Consulta su estado en tu actividad financiera.',
            ),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(userFacingError(e))));
      }
    } finally {
      if (mounted) {
        setState(() => busy = false);
        await refresh();
      }
    }
  }

  @override
  Widget build(BuildContext context) => !pending
      ? const SizedBox.shrink()
      : Card(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Hay un intento de pago pendiente. Consulta su estado y retómalo antes de iniciar otra compra.',
                ),
                TextButton.icon(
                  onPressed: busy ? null : resume,
                  icon: busy
                      ? const AppLoader(
                          fullscreen: false,
                          compact: true,
                          message: 'Consultando pago...',
                        )
                      : const Icon(Icons.restore),
                  label: Text(busy ? 'Consultando…' : 'Retomar pago pendiente'),
                ),
              ],
            ),
          ),
        );
}
