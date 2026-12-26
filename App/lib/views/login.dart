import 'package:flutter/material.dart';
import 'package:flutter_zoom_drawer/flutter_zoom_drawer.dart';
import 'package:provider/provider.dart';

import '../core/navigation.dart';
import '../helpers/auth_navigation_helper.dart';
import '../helpers/error_message_helper.dart';
import '../services/auth_service.dart';
import '../widgets/auth/auth_design.dart';
import 'auth/email_verification_page.dart';
import 'auth/password_recovery_page.dart';

class LoginPage extends StatefulWidget {
  const LoginPage({super.key});
  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final emailController = TextEditingController();
  final passwordController = TextEditingController();
  bool _loadingLogin = false;
  bool _loadingGoogle = false;
  bool _passwordVisible = false;
  bool _rememberSession = true;
  String? _emailError;
  String? _passwordError;
  String? _error;
  bool get _busy => _loadingLogin || _loadingGoogle;

  Future<void> _login() async {
    if (_busy) return;
    final input = emailController.text.trim();
    final password = passwordController.text;
    setState(() {
      _error = null;
      _emailError = input.isEmpty
          ? 'Ingresa tu email o nombre de usuario'
          : null;
      _passwordError = password.isEmpty ? 'Ingresa tu contraseña' : null;
    });
    if (_emailError != null || _passwordError != null) return;
    FocusScope.of(context).unfocus();
    final auth = context.read<AuthService>();
    setState(() => _loadingLogin = true);
    final isEmail = input.contains('@');
    try {
      final response = await auth.login(
        email: isEmail ? input : null,
        username: isEmail ? null : input,
        password: password,
        rememberSession: _rememberSession,
      );
      if (!mounted) return;
      await completeSignIn(
        context,
        response,
        rememberSession: _rememberSession,
      );
    } catch (e) {
      if (!mounted) return;
      if (e is ApiException &&
          e.message.toLowerCase().contains('email not verified')) {
        if (isEmail) {
          Navigator.of(context).push(
            MaterialPageRoute(
              builder: (_) => EmailVerificationPage(
                email: input,
                password: password,
                deliverySent: false,
                rememberSession: _rememberSession,
              ),
            ),
          );
        } else {
          setState(
            () => _error = 'Ingresa con tu email para verificar la cuenta.',
          );
        }
      } else {
        setState(() => _error = userFacingError(e));
      }
    } finally {
      if (mounted) setState(() => _loadingLogin = false);
    }
  }

  Future<void> _google() async {
    if (_busy) return;
    FocusScope.of(context).unfocus();
    final auth = context.read<AuthService>();
    setState(() {
      _loadingGoogle = true;
      _error = null;
    });
    try {
      final response = await auth.loginWithGoogle(
        forceAccountSelection: true,
        rememberSession: _rememberSession,
      );
      if (!mounted) return;
      await completeSignIn(
        context,
        response,
        rememberSession: _rememberSession,
      );
    } catch (e) {
      if (mounted) setState(() => _error = userFacingError(e));
    } finally {
      if (mounted) setState(() => _loadingGoogle = false);
    }
  }

  @override
  Widget build(BuildContext context) => AuthPageScaffold(
    title: '¡Hola de nuevo!',
    subtitle: 'Ingresá con tu cuenta para continuar.',
    busy: _busy,
    backIcon: Icons.menu_rounded,
    backTooltip: 'Abrir menú',
    onBack: () {
      final drawer = ZoomDrawer.of(context);
      if (drawer != null) {
        drawer.toggle();
      } else {
        goToHome(context);
      }
    },
    children: [
      AutofillGroup(
        child: Column(
          children: [
            AuthField(
              controller: emailController,
              label: 'Email o usuario',
              icon: Icons.mail_outline_rounded,
              keyboardType: TextInputType.emailAddress,
              errorText: _emailError,
              enabled: !_busy,
              autofillHints: const [AutofillHints.username],
              onChanged: (_) => setState(() {
                _emailError = null;
                _error = null;
              }),
            ),
            const SizedBox(height: 14),
            AuthField(
              controller: passwordController,
              label: 'Contraseña',
              icon: Icons.lock_outline_rounded,
              errorText: _passwordError,
              obscureText: !_passwordVisible,
              enabled: !_busy,
              onToggleVisibility: () =>
                  setState(() => _passwordVisible = !_passwordVisible),
              autofillHints: const [AutofillHints.password],
              textInputAction: TextInputAction.done,
              onSubmitted: (_) => _login(),
              onChanged: (_) => setState(() {
                _passwordError = null;
                _error = null;
              }),
            ),
          ],
        ),
      ),
      const SizedBox(height: 10),
      Wrap(
        alignment: WrapAlignment.spaceBetween,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Semantics(
                label: 'Recordarme',
                child: Switch(
                  value: _rememberSession,
                  thumbColor: const WidgetStatePropertyAll(Colors.white),
                  activeTrackColor: AuthColors.accent,
                  onChanged: _busy
                      ? null
                      : (value) => setState(() => _rememberSession = value),
                ),
              ),
              const Text(
                'Recordarme',
                style: TextStyle(color: AuthColors.ink, fontSize: 14),
              ),
            ],
          ),
          TextButton(
            onPressed: _busy
                ? null
                : () => Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => PasswordRecoveryPage(
                        initialEmail: emailController.text.trim(),
                      ),
                    ),
                  ),
            style: TextButton.styleFrom(foregroundColor: AuthColors.link),
            child: const Text('Olvidé mi contraseña'),
          ),
        ],
      ),
      if (_error != null)
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Semantics(
            liveRegion: true,
            child: Text(
              _error!,
              style: const TextStyle(color: AuthColors.error),
            ),
          ),
        ),
      const SizedBox(height: 14),
      AuthPrimaryButton(
        label: 'Ingresar',
        onPressed: _busy ? null : _login,
        loading: _loadingLogin,
      ),
      const AuthDivider(label: 'o continuá con'),
      AuthGoogleButton(
        label: 'Continuar con Google',
        onPressed: _busy ? null : _google,
        loading: _loadingGoogle,
      ),
      AuthFooter(
        prompt: '¿No tenés una cuenta?',
        action: 'Registrate',
        onPressed: _busy
            ? null
            : () => Navigator.pushReplacementNamed(context, '/register'),
      ),
      const SizedBox(height: 12),
      TextButton.icon(
        onPressed: _busy ? null : () => goToHome(context),
        style: TextButton.styleFrom(
          backgroundColor: AuthColors.accent.withValues(alpha: .08),
          foregroundColor: AuthColors.link,
          minimumSize: const Size(double.infinity, 52),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
          shape: const StadiumBorder(),
        ),
        icon: const Icon(Icons.explore_outlined),
        label: const Text('Explorar sin iniciar sesión'),
      ),
    ],
  );

  @override
  void dispose() {
    emailController.dispose();
    passwordController.dispose();
    super.dispose();
  }
}
