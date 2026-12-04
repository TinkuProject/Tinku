import 'package:flutter/material.dart';

final GlobalKey<NavigatorState> navigatorKey = GlobalKey<NavigatorState>();

void goToHome(BuildContext context) {
  Navigator.of(context).pushNamedAndRemoveUntil('/home', (_) => false);
}
