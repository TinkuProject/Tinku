import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/navigation.dart';
import '../models/auth_response_model.dart';
import '../providers/notification_provider.dart';
import '../providers/user_provider.dart';

Future<void> completeSignIn(
  BuildContext context,
  AuthResponse response, {
  bool rememberSession = true,
}) async {
  final user = context.read<UserProvider>();
  final notifications = context.read<NotificationProvider>();
  await user.setSession(
    user: response.profile,
    accessToken: response.accessToken,
    refreshToken: response.refreshToken,
    rememberSession: rememberSession,
  );
  notifications.reset();
  try {
    await notifications.loadUnreadCount();
  } catch (_) {
    // Notification availability must not keep a valid session on the login form.
  }
  if (context.mounted) goToHome(context);
}
