class SessionManager {
  static String? _accessToken;
  static String? _refreshToken;
  static bool _rememberSession = true;

  static String? get accessToken => _accessToken;
  static String? get refreshToken => _refreshToken;
  static bool get rememberSession => _rememberSession;

  static void setSession({
    required String accessToken,
    String? refreshToken,
    bool rememberSession = true,
  }) {
    _accessToken = accessToken;
    _refreshToken = refreshToken;
    _rememberSession = rememberSession;
  }

  static void clear() {
    _accessToken = null;
    _refreshToken = null;
    _rememberSession = true;
  }

  static bool get isAuthenticated =>
      _accessToken != null && _accessToken!.isNotEmpty;
}
