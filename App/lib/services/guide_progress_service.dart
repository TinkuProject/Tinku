import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/guide_model.dart';

class GuideProgressService {
  final Map<String, String> _memory = {};
  final Set<String> _welcomeClaims = {};
  String key(String scope, GuideDefinition guide) =>
      'tinku.guides.app.${Uri.encodeComponent(scope)}.${guide.id}.v${guide.version}';

  Future<String?> _read(String key) async {
    if (_memory.containsKey(key)) return _memory[key];
    try {
      return (await SharedPreferences.getInstance()).getString(key) ??
          _memory[key];
    } catch (_) {
      return _memory[key];
    }
  }

  Future<void> _write(String key, String value) async {
    _memory[key] = value;
    try {
      await (await SharedPreferences.getInstance()).setString(key, value);
    } catch (_) {
      // Guides remain usable for this process if local storage is unavailable.
    }
  }

  Future<GuideProgress> load(String scope, GuideDefinition guide) async {
    try {
      final raw = await _read(key(scope, guide));
      return raw == null
          ? const GuideProgress()
          : GuideProgress.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } catch (_) {
      return const GuideProgress();
    }
  }

  Future<void> save(
    String scope,
    GuideDefinition guide,
    GuideProgress progress,
  ) => _write(key(scope, guide), jsonEncode(progress.toJson()));

  Future<bool> claimWelcome(String scope) async {
    final welcomeKey =
        'tinku.guides.app.${Uri.encodeComponent(scope)}.welcome.v1';
    if (!_welcomeClaims.add(welcomeKey)) return false;
    if (await _read(welcomeKey) != null) return false;
    // Claim before displaying: leaving Home also counts as having been offered.
    await _write(welcomeKey, 'offered');
    return true;
  }
}
