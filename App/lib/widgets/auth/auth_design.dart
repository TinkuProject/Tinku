import 'package:tinkuapp/widgets/common/loaders/app_loader.dart';
import 'dart:math' as math;

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../config/legal_links.dart';
import '../../core/navigation.dart';
import '../../ui/themes/colors.dart';

class AuthColors {
  static const background = AppColors.background;
  static const ink = AppColors.textPrimary;
  static const muted = AppColors.textSecondary;
  static const link = AppColors.mediumBlue;
  static const accent = AppColors.darkBlue;
  static const border = AppColors.border;
  static const error = Color(0xFFB3261E);
  static const gradient = LinearGradient(
    colors: [AppColors.navyBlue, AppColors.darkBlue],
  );
}

class AuthPageScaffold extends StatelessWidget {
  const AuthPageScaffold({
    super.key,
    required this.title,
    required this.subtitle,
    required this.children,
    required this.onBack,
    this.backIcon = Icons.arrow_back_rounded,
    this.backTooltip = 'Volver',
    this.compactHeader = false,
    this.busy = false,
  });

  final String title;
  final String subtitle;
  final List<Widget> children;
  final VoidCallback onBack;
  final IconData backIcon;
  final String backTooltip;
  final bool compactHeader;
  final bool busy;

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
    value: const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.dark,
      statusBarBrightness: Brightness.light,
      systemNavigationBarColor: AuthColors.background,
      systemNavigationBarIconBrightness: Brightness.dark,
    ),
    child: PopScope(
      canPop: !busy,
      child: Scaffold(
        backgroundColor: AuthColors.background,
        body: Stack(
          children: [
            Positioned.fill(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [
                      AppColors.softBlue.withValues(alpha: .12),
                      Colors.white,
                      AppColors.softBlue.withValues(alpha: .06),
                    ],
                  ),
                ),
              ),
            ),
            const Positioned(
              top: 0,
              left: 0,
              right: 0,
              height: 200,
              child: IgnorePointer(child: CustomPaint(painter: _HeaderWaves())),
            ),
            SafeArea(
              child: LayoutBuilder(
                builder: (context, constraints) => SingleChildScrollView(
                  keyboardDismissBehavior:
                      ScrollViewKeyboardDismissBehavior.onDrag,
                  child: ConstrainedBox(
                    constraints: BoxConstraints(
                      minHeight: constraints.maxHeight,
                    ),
                    child: Align(
                      alignment: Alignment.topCenter,
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 500),
                        child: Padding(
                          padding: EdgeInsets.fromLTRB(
                            constraints.maxWidth < 360 ? 20 : 28,
                            8,
                            constraints.maxWidth < 360 ? 20 : 28,
                            24,
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              SizedBox(
                                height: compactHeader ? 90 : 140,
                                child: Stack(
                                  children: [
                                    Positioned(
                                      top: 8,
                                      left: 0,
                                      child: _RoundNavigationButton(
                                        icon: backIcon,
                                        tooltip: backTooltip,
                                        onPressed: busy ? null : onBack,
                                      ),
                                    ),
                                    Positioned(
                                      top: 8,
                                      right: 0,
                                      child: _RoundNavigationButton(
                                        icon: Icons.home_outlined,
                                        tooltip: 'Inicio',
                                        onPressed: busy
                                            ? null
                                            : () => goToHome(context),
                                      ),
                                    ),
                                    Align(
                                      alignment: Alignment(
                                        0,
                                        compactHeader ? .04 : .3,
                                      ),
                                      child: ShaderMask(
                                        shaderCallback: (bounds) =>
                                            const LinearGradient(
                                              colors: [
                                                AppColors.navyBlue,
                                                AppColors.mediumBlue,
                                              ],
                                            ).createShader(bounds),
                                        child: const Text(
                                          'TINKU',
                                          textScaler: TextScaler.noScaling,
                                          style: TextStyle(
                                            color: Colors.white,
                                            fontSize: 38,
                                            fontWeight: FontWeight.w900,
                                            letterSpacing: -.9,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              Text(
                                title,
                                style: const TextStyle(
                                  color: AuthColors.ink,
                                  fontSize: 28,
                                  fontWeight: FontWeight.w800,
                                  letterSpacing: -.7,
                                  height: 1.2,
                                ),
                              ),
                              const SizedBox(height: 6),
                              Text(
                                subtitle,
                                style: const TextStyle(
                                  color: AuthColors.muted,
                                  fontSize: 16,
                                  height: 1.45,
                                ),
                              ),
                              const SizedBox(height: 24),
                              ...children,
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

class _HeaderWaves extends CustomPainter {
  const _HeaderWaves();
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width, h = size.height;
    final wave = Path()
      ..lineTo(w, 0)
      ..lineTo(w, h * .33)
      ..cubicTo(w * .77, h * .37, w * .80, h * .98, w * .40, h * .82)
      ..cubicTo(w * .20, h * .62, w * .12, h * .64, 0, h * .76)
      ..close();
    canvas.drawPath(
      wave,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            AppColors.softBlue.withValues(alpha: .24),
            AppColors.navyBlue.withValues(alpha: .18),
            AppColors.softBlue.withValues(alpha: .12),
          ],
        ).createShader(Offset.zero & size),
    );
  }

  @override
  bool shouldRepaint(covariant _HeaderWaves oldDelegate) => false;
}

class _RoundNavigationButton extends StatelessWidget {
  const _RoundNavigationButton({
    required this.icon,
    required this.tooltip,
    required this.onPressed,
  });
  final IconData icon;
  final String tooltip;
  final VoidCallback? onPressed;
  @override
  Widget build(BuildContext context) => IconButton.filledTonal(
    onPressed: onPressed,
    tooltip: tooltip,
    icon: Icon(icon, size: 22),
    style: IconButton.styleFrom(
      backgroundColor: Colors.white.withValues(alpha: .82),
      foregroundColor: AuthColors.ink,
      minimumSize: const Size(48, 48),
      side: BorderSide(color: Colors.white.withValues(alpha: .85)),
    ),
  );
}

class AuthField extends StatelessWidget {
  const AuthField({
    super.key,
    required this.controller,
    required this.label,
    required this.icon,
    this.errorText,
    this.obscureText = false,
    this.onToggleVisibility,
    this.onChanged,
    this.keyboardType,
    this.autofillHints,
    this.textInputAction = TextInputAction.next,
    this.onSubmitted,
    this.enabled = true,
  });
  final TextEditingController controller;
  final String label;
  final IconData icon;
  final String? errorText;
  final bool obscureText;
  final VoidCallback? onToggleVisibility;
  final ValueChanged<String>? onChanged;
  final TextInputType? keyboardType;
  final Iterable<String>? autofillHints;
  final TextInputAction textInputAction;
  final ValueChanged<String>? onSubmitted;
  final bool enabled;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(18),
      boxShadow: [
        BoxShadow(
          color: AppColors.navyBlue.withValues(alpha: .045),
          blurRadius: 10,
          offset: const Offset(0, 3),
        ),
      ],
    ),
    child: TextField(
      controller: controller,
      enabled: enabled,
      onChanged: onChanged,
      obscureText: obscureText,
      keyboardType: keyboardType,
      autofillHints: autofillHints,
      autocorrect: onToggleVisibility == null,
      enableSuggestions: onToggleVisibility == null,
      textInputAction: textInputAction,
      onSubmitted: onSubmitted,
      style: const TextStyle(color: AuthColors.ink, fontSize: 16, height: 1.25),
      decoration: InputDecoration(
        labelText: label,
        floatingLabelBehavior: FloatingLabelBehavior.never,
        errorText: errorText,
        errorMaxLines: 3,
        isDense: true,
        filled: true,
        fillColor: Colors.white.withValues(alpha: .86),
        labelStyle: const TextStyle(
          color: AuthColors.muted,
          fontSize: 16,
          height: 1.25,
        ),
        prefixIcon: Icon(icon, color: AuthColors.muted, size: 22),
        prefixIconConstraints: const BoxConstraints(
          minWidth: 52,
          minHeight: 56,
        ),
        suffixIcon: onToggleVisibility == null
            ? null
            : IconButton(
                tooltip: obscureText ? 'Mostrar $label' : 'Ocultar $label',
                onPressed: enabled ? onToggleVisibility : null,
                icon: Icon(
                  obscureText
                      ? Icons.visibility_off_outlined
                      : Icons.visibility_outlined,
                  color: AuthColors.muted,
                  size: 22,
                ),
              ),
        contentPadding: const EdgeInsets.symmetric(
          vertical: 18,
          horizontal: 16,
        ),
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(18)),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(18),
          borderSide: const BorderSide(color: AuthColors.border),
        ),
        disabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(18),
          borderSide: const BorderSide(color: AuthColors.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(18),
          borderSide: const BorderSide(color: AuthColors.link, width: 1.5),
        ),
      ),
    ),
  );
}

class AuthPrimaryButton extends StatelessWidget {
  const AuthPrimaryButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.loading = false,
  });
  final String label;
  final VoidCallback? onPressed;
  final bool loading;
  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      gradient: onPressed == null && !loading ? null : AuthColors.gradient,
      color: onPressed == null && !loading ? AppColors.surfaceSoft : null,
      borderRadius: BorderRadius.circular(30),
      boxShadow: onPressed == null
          ? []
          : [
              BoxShadow(
                color: AuthColors.accent.withValues(alpha: .15),
                blurRadius: 18,
                offset: const Offset(0, 7),
              ),
            ],
    ),
    child: FilledButton(
      onPressed: loading ? null : onPressed,
      style: FilledButton.styleFrom(
        backgroundColor: Colors.transparent,
        disabledBackgroundColor: Colors.transparent,
        foregroundColor: Colors.white,
        disabledForegroundColor: loading ? Colors.white : AuthColors.muted,
        shadowColor: Colors.transparent,
        minimumSize: const Size(double.infinity, 56),
        padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 20),
        textStyle: const TextStyle(
          fontFamily: 'Roboto',
          fontSize: 17,
          fontWeight: FontWeight.w700,
        ),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(30)),
      ),
      child: loading
          ? const SizedBox(
              width: 22,
              height: 22,
              child: AppLoader(
                fullscreen: false,
                compact: true,
                color: Colors.white,
              ),
            )
          : Text(label),
    ),
  );
}

class AuthDivider extends StatelessWidget {
  const AuthDivider({super.key, required this.label});
  final String label;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 18),
    child: Row(
      children: [
        const Expanded(child: Divider(color: AuthColors.border)),
        Flexible(
          flex: 2,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Text(
              label,
              textAlign: TextAlign.center,
              style: const TextStyle(color: AuthColors.muted, fontSize: 14),
            ),
          ),
        ),
        const Expanded(child: Divider(color: AuthColors.border)),
      ],
    ),
  );
}

class AuthGoogleButton extends StatelessWidget {
  const AuthGoogleButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.loading = false,
  });
  final String label;
  final VoidCallback? onPressed;
  final bool loading;
  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: Colors.white.withValues(alpha: .85),
      borderRadius: BorderRadius.circular(30),
      boxShadow: [
        BoxShadow(
          color: AppColors.navyBlue.withValues(alpha: .08),
          blurRadius: 7,
          offset: const Offset(0, 3),
        ),
      ],
    ),
    child: OutlinedButton.icon(
      onPressed: loading ? null : onPressed,
      style: OutlinedButton.styleFrom(
        foregroundColor: AuthColors.ink,
        side: const BorderSide(color: AuthColors.border),
        minimumSize: const Size(double.infinity, 56),
        padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 16),
        textStyle: const TextStyle(
          fontFamily: 'Roboto',
          fontSize: 15,
          fontWeight: FontWeight.w600,
        ),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(30)),
      ),
      icon: loading
          ? const SizedBox(
              width: 22,
              height: 22,
              child: AppLoader(fullscreen: false, compact: true),
            )
          : const ExcludeSemantics(
              child: SizedBox(
                width: 26,
                height: 26,
                child: CustomPaint(painter: _GoogleMark()),
              ),
            ),
      label: Text(loading ? 'Conectando con Google…' : label),
    ),
  );
}

class _GoogleMark extends CustomPainter {
  const _GoogleMark();
  @override
  void paint(Canvas canvas, Size size) {
    canvas.save();
    canvas.scale(size.width / 26, size.height / 26);
    const bounds = Rect.fromLTWH(3, 3, 20, 20);
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 4.4;
    for (final arc in [
      (45.0, 90.0, const Color(0xFF34A853)),
      (135.0, 60.0, const Color(0xFFFBBC05)),
      (195.0, 120.0, const Color(0xFFEA4335)),
      (0.0, 45.0, const Color(0xFF4285F4)),
    ]) {
      canvas.drawArc(
        bounds,
        arc.$1 * math.pi / 180,
        arc.$2 * math.pi / 180,
        false,
        paint..color = arc.$3,
      );
    }
    canvas.drawLine(
      const Offset(13, 13),
      const Offset(25, 13),
      paint..color = const Color(0xFF4285F4),
    );
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _GoogleMark oldDelegate) => false;
}

class AuthFooter extends StatelessWidget {
  const AuthFooter({
    super.key,
    required this.prompt,
    required this.action,
    required this.onPressed,
  });
  final String prompt;
  final String action;
  final VoidCallback? onPressed;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 10),
    child: Wrap(
      alignment: WrapAlignment.center,
      crossAxisAlignment: WrapCrossAlignment.center,
      spacing: 6,
      children: [
        Text(
          prompt,
          style: const TextStyle(color: AuthColors.ink, fontSize: 14),
        ),
        TextButton(
          onPressed: onPressed,
          style: TextButton.styleFrom(foregroundColor: AuthColors.link),
          child: Text(action),
        ),
      ],
    ),
  );
}

class AuthTermsConsent extends StatefulWidget {
  const AuthTermsConsent({
    super.key,
    required this.value,
    required this.onChanged,
  });
  final bool value;
  final ValueChanged<bool>? onChanged;
  @override
  State<AuthTermsConsent> createState() => _AuthTermsConsentState();
}

class _AuthTermsConsentState extends State<AuthTermsConsent> {
  late final TapGestureRecognizer terms = TapGestureRecognizer()
    ..onTap = () => open(LegalLinks.terms);
  late final TapGestureRecognizer privacy = TapGestureRecognizer()
    ..onTap = () => open(LegalLinks.privacy);
  Future<void> open(String url) async {
    try {
      final opened = await launchUrl(
        Uri.parse(url),
        mode: LaunchMode.externalApplication,
      );
      if (!opened) throw StateError('Could not open legal document');
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('No se pudo abrir el documento. Intenta nuevamente.'),
          ),
        );
      }
    }
  }

  @override
  void dispose() {
    terms.dispose();
    privacy.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      SizedBox(
        width: 40,
        height: 48,
        child: Checkbox(
          value: widget.value,
          activeColor: AuthColors.accent,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(5)),
          semanticLabel: 'Aceptar términos y política de privacidad',
          onChanged: widget.onChanged == null
              ? null
              : (value) => widget.onChanged!(value ?? false),
        ),
      ),
      const SizedBox(width: 6),
      Expanded(
        child: Padding(
          padding: const EdgeInsets.only(top: 12, bottom: 10),
          child: Text.rich(
            TextSpan(
              children: [
                const TextSpan(text: 'Acepto los '),
                TextSpan(
                  text: 'Términos',
                  recognizer: terms,
                  style: const TextStyle(
                    color: AuthColors.link,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const TextSpan(text: ' y la '),
                TextSpan(
                  text: 'Política de privacidad',
                  recognizer: privacy,
                  style: const TextStyle(
                    color: AuthColors.link,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const TextSpan(text: '.'),
              ],
            ),
            style: const TextStyle(
              color: AuthColors.ink,
              fontSize: 14,
              height: 1.5,
            ),
          ),
        ),
      ),
    ],
  );
}
