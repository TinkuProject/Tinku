import 'dart:async';
import 'dart:convert';
import 'package:uuid/uuid.dart';
import '../config/config.dart';
import 'auth_service.dart';

class EngagementService {
  static final _instances = Expando<EngagementService>();
  factory EngagementService(AuthService auth) =>
      _instances[auth] ??= EngagementService._(auth);
  EngagementService._(this.auth);
  final AuthService auth;
  final List<Map<String, dynamic>> _queue = [];
  Timer? _timer;
  bool _sending = false;
  Future<void> recordOpening(int businessId, {bool product = false}) async {
    // Openings go immediately, including guests. A UUID keeps retries idempotent.
    final event = {
      'event_id': const Uuid().v4(),
      'business_id': businessId,
      'action': product ? 'product_open' : 'detail_open',
    };
    try {
      final token = await auth.getValidAccessToken();
      for (var attempt = 0; attempt < 2; attempt++) {
        try {
          final response = await auth.client.post(
            Uri.parse('${Config.baseUrl}/explore/engagement'),
            headers: {
              'Content-Type': 'application/json',
              if (token != null) 'Authorization': 'Bearer $token',
            },
            body: jsonEncode({
              'events': [event],
            }),
          );
          if (response.statusCode < 500) break;
        } catch (_) {
          if (attempt == 1) break;
        }
      }
    } catch (_) {
      // Metrics must not prevent opening the business or product.
    }
  }

  void record(int businessId, String action, {int? boostId}) {
    if (_queue.length >= 200) _queue.removeAt(0);
    _queue.add({
      'event_id': const Uuid().v4(),
      'business_id': businessId,
      'action': action,
      if (boostId != null) 'boost_id': boostId,
    });
    _timer ??= Timer(const Duration(seconds: 3), () {
      _timer = null;
      unawaited(_flush());
    });
  }

  Future<void> _flush() async {
    if (_sending || _queue.isEmpty) return;
    _sending = true;
    final batch = _queue.take(50).toList();
    _queue.removeRange(0, batch.length);
    try {
      final token = await auth.getValidAccessToken();
      // Metrics are best effort. One retry retains IDs so the server cannot count
      // the same acknowledged batch twice after an ambiguous network failure.
      for (var attempt = 0; attempt < 2; attempt++) {
        try {
          final r = await auth.client.post(
            Uri.parse('${Config.baseUrl}/explore/engagement'),
            headers: {
              'Content-Type': 'application/json',
              if (token != null) 'Authorization': 'Bearer $token',
            },
            body: jsonEncode({'events': batch}),
          );
          if (r.statusCode < 500) break;
        } catch (_) {
          if (attempt == 1) break;
        }
        await Future<void>.delayed(const Duration(seconds: 2));
      }
    } catch (_) {
      /* Analytics must never interrupt navigation. */
    } finally {
      _sending = false;
      if (_queue.isNotEmpty) {
        _timer ??= Timer(const Duration(seconds: 3), () {
          _timer = null;
          unawaited(_flush());
        });
      }
    }
  }
}
