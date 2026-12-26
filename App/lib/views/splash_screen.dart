import 'package:tinkuapp/widgets/common/loaders/app_loader.dart';
import 'package:flutter/material.dart';
import 'dart:async';
import 'package:provider/provider.dart';
import '../controllers/shared/notification/notification_controller.dart';
import '../providers/user_provider.dart';
import '../core/navigation.dart';
import '../services/public_links_service.dart';
import '../ui/themes/colors.dart';
import 'package:flutter_zoom_drawer/flutter_zoom_drawer.dart';

class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenPageState();
}

class _SplashScreenPageState extends State<SplashScreen> {
  bool _showButton = false;
  bool _sessionHandled = false;
  bool _navigated = false;
  bool _notificationsStarted = false;
  late NotificationController notifC;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();

    notifC = context.read<NotificationController>();

    final userProvider = context.watch<UserProvider>();
    final links = context.watch<PublicLinksService?>();

    if (userProvider.isLoading) return;
    final userId = userProvider.user?.id;
    if (userId != null && !_notificationsStarted) {
      _notificationsStarted = true;
      unawaited(_initializeNotifications(userId));
    }
    if (links?.hasPending == true && !_navigated) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _handleStart();
      });
      return;
    }
    if (_sessionHandled) return;
    _sessionHandled = true;

    _handleNavigation(userProvider);
  }

  Future<void> _handleNavigation(UserProvider userProvider) async {
    final user = userProvider.user;

    if (user != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _handleStart();
      });
    } else {
      await Future.delayed(const Duration(seconds: 2));
      if (!mounted) return;

      setState(() {
        _showButton = true;
      });
    }
  }

  Future<void> _initializeNotifications(String userId) async {
    // Preserve notifications when a public link bypasses the welcome screen.
    // Initialization must never hold up navigation on a slow connection.
    try {
      await Future<void>.delayed(Duration.zero);
      await notifC.initRealtime(userId);
    } catch (_) {
      /* Notifications can refresh from their screen. */
    }
  }

  void _handleStart() {
    if (_navigated) return;
    _navigated = true;
    goToHome(context);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      PublicLinksService.instance.markNavigationReady();
    });
  }

  @override
  Widget build(BuildContext context) {
    final isLoading = context.watch<UserProvider>().isLoading;

    return Stack(
      children: [
        // Imagen de fondo
        Container(
          decoration: const BoxDecoration(
            image: DecorationImage(
              image: AssetImage("assets/icons/cover.jpeg"),
              fit: BoxFit.cover,
            ),
          ),
        ),

        Scaffold(
          backgroundColor: Colors.transparent,
          appBar: AppBar(
            backgroundColor: Colors.transparent,
            elevation: 0,
            leading: IconButton(
              icon: const Icon(Icons.menu, color: AppColors.pureWhite),
              onPressed: () => ZoomDrawer.of(context)?.toggle(),
            ),
          ),

          body: isLoading || !_showButton
              ? const Center(
                  child: AppLoader(
                    fullscreen: false,
                    compact: true,
                    color: AppColors.pureWhite,
                  ),
                )
              : AnimatedOpacity(
                  duration: const Duration(milliseconds: 500),
                  opacity: _showButton ? 1.0 : 0.0,
                  child: Align(
                    alignment: Alignment.bottomCenter,
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 32,
                        vertical: 220,
                      ),
                      child: ElevatedButton(
                        onPressed: _showButton ? _handleStart : null,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.pureWhite,
                          minimumSize: const Size(double.infinity, 50),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                        ),
                        child: const Text(
                          "Comenzar aventura",
                          style: TextStyle(
                            fontSize: 16,
                            color: AppColors.navyBlue,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
        ),
      ],
    );
  }
}
