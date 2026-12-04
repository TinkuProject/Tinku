import 'package:shared_preferences/shared_preferences.dart';

class LocationPreferences {
  static const _initialPromptKey = 'location_initial_prompt_handled';
  static bool _initialPromptClaimed = false;

  /// Claims the automatic prompt once per installation, across Home instances.
  /// The OS permission remains the source of truth for access to the location.
  static Future<bool> claimInitialPrompt() async {
    if (_initialPromptClaimed) return false;
    _initialPromptClaimed = true;

    try {
      final preferences = await SharedPreferences.getInstance();
      if (preferences.getBool(_initialPromptKey) == true) return false;

      // Save before showing a prompt so cancelling it is also remembered.
      return await preferences.setBool(_initialPromptKey, true);
    } catch (_) {
      // If preferences are unavailable, activation remains a manual action.
      return false;
    }
  }
}
