import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../helpers/auth_navigation_helper.dart';
import '../helpers/error_message_helper.dart';
import '../services/auth_service.dart';
import '../widgets/auth/auth_design.dart';
import 'auth/email_verification_page.dart';

class RegisterPage extends StatefulWidget {
  const RegisterPage({super.key});
  @override
  State<RegisterPage> createState() => _RegisterPageState();
}

class _RegisterPageState extends State<RegisterPage> {
  final usernameController = TextEditingController();
  final emailController = TextEditingController();
  final passwordController = TextEditingController();
  final repeatPasswordController = TextEditingController();
  bool _passwordVisible = false;
  bool _repeatPasswordVisible = false;
  bool _loadingGoogle = false;
  bool _loadingRegister = false;
  bool _acceptedTerms = false;
  String? _usernameError;
  String? _emailError;
  String? _passwordError;
  String? _repeatPasswordError;
  String? _error;
  bool get _busy => _loadingGoogle || _loadingRegister;

  Future<void> _register() async {
    if (_busy || !_acceptedTerms) return;
    final username = usernameController.text.trim();
    final email = emailController.text.trim();
    final password = passwordController.text;
    final repeatPassword = repeatPasswordController.text;
    if (!_validateForm(
      username: username,
      email: email,
      password: password,
      repeatPassword: repeatPassword,
    )) {
      return;
    }
    FocusScope.of(context).unfocus();
    final auth = context.read<AuthService>();
    setState(() {
      _loadingRegister = true;
      _error = null;
    });
    try {
      final result = await auth.register(
        username: username,
        email: email,
        password: password,
      );
      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(
          builder: (_) => EmailVerificationPage(
            email: result.email,
            password: password,
            deliverySent: result.deliverySent,
          ),
        ),
      );
    } catch (e) {
      if (mounted) setState(() => _error = userFacingError(e));
    } finally {
      if (mounted) setState(() => _loadingRegister = false);
    }
  }

  Future<void> _google() async {
    if (_busy || !_acceptedTerms) return;
    FocusScope.of(context).unfocus();
    final auth = context.read<AuthService>();
    setState(() {
      _loadingGoogle = true;
      _error = null;
    });
    try {
      final response = await auth.loginWithGoogle(forceAccountSelection: true);
      if (!mounted) return;
      await completeSignIn(context, response);
    } catch (e) {
      if (mounted) setState(() => _error = userFacingError(e));
    } finally {
      if (mounted) setState(() => _loadingGoogle = false);
    }
  }

  @override
  Widget build(BuildContext context) => AuthPageScaffold(
    title: 'Registrarme',
    subtitle: 'Creá tu cuenta para empezar.',
    compactHeader: true,
    busy: _busy,
    onBack: () {
      final navigator = Navigator.of(context);
      if (navigator.canPop()) {
        navigator.pop();
      } else {
        navigator.pushReplacementNamed('/login');
      }
    },
    children: [
      AutofillGroup(
        child: Column(
          children: [
            AuthField(
              controller: usernameController,
              label: 'Nombre de usuario',
              icon: Icons.person_outline_rounded,
              errorText: _usernameError,
              enabled: !_busy,
              autofillHints: const [AutofillHints.newUsername],
              onChanged: (_) => _clearError('username'),
            ),
            const SizedBox(height: 14),
            AuthField(
              controller: emailController,
              label: 'Email',
              icon: Icons.mail_outline_rounded,
              errorText: _emailError,
              enabled: !_busy,
              keyboardType: TextInputType.emailAddress,
              autofillHints: const [AutofillHints.email],
              onChanged: (_) => _clearError('email'),
            ),
            const SizedBox(height: 14),
            AuthField(
              controller: passwordController,
              label: 'Contraseña',
              icon: Icons.lock_outline_rounded,
              errorText: _passwordError,
              enabled: !_busy,
              obscureText: !_passwordVisible,
              autofillHints: const [AutofillHints.newPassword],
              onChanged: (_) => _clearError('password'),
              onToggleVisibility: () =>
                  setState(() => _passwordVisible = !_passwordVisible),
            ),
            const SizedBox(height: 14),
            AuthField(
              controller: repeatPasswordController,
              label: 'Confirmar contraseña',
              icon: Icons.lock_outline_rounded,
              errorText: _repeatPasswordError,
              enabled: !_busy,
              obscureText: !_repeatPasswordVisible,
              autofillHints: const [AutofillHints.newPassword],
              textInputAction: TextInputAction.done,
              onSubmitted: (_) => _register(),
              onChanged: (_) => _clearError('repeatPassword'),
              onToggleVisibility: () => setState(
                () => _repeatPasswordVisible = !_repeatPasswordVisible,
              ),
            ),
          ],
        ),
      ),
      const SizedBox(height: 12),
      AuthTermsConsent(
        value: _acceptedTerms,
        onChanged: _busy
            ? null
            : (value) => setState(() => _acceptedTerms = value),
      ),
      if (_error != null)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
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
        label: 'Registrarme',
        onPressed: _busy || !_acceptedTerms ? null : _register,
        loading: _loadingRegister,
      ),
      const AuthDivider(label: 'o registrate con'),
      AuthGoogleButton(
        label: 'Registrarme con Google',
        onPressed: _busy || !_acceptedTerms ? null : _google,
        loading: _loadingGoogle,
      ),
      AuthFooter(
        prompt: '¿Ya tenés una cuenta?',
        action: 'Iniciar sesión',
        onPressed: _busy
            ? null
            : () => Navigator.pushReplacementNamed(context, '/login'),
      ),
    ],
  );

  bool _validateForm({
    required String username,
    required String email,
    required String password,
    required String repeatPassword,
  }) {
    String? usernameError, emailError, passwordError, repeatPasswordError;
    if (username.isEmpty) {
      usernameError = 'Ingresa un nombre de usuario';
    } else if (username.length < 3) {
      usernameError = 'El usuario debe tener al menos 3 caracteres';
    } else if (username.length > 20) {
      usernameError = 'El usuario no puede superar 20 caracteres';
    } else if (!RegExp(r'^[a-zA-Z0-9_]+$').hasMatch(username)) {
      usernameError = 'Usa sólo letras, números y guion bajo';
    }
    if (email.isEmpty) {
      emailError = 'Ingresa tu email';
    } else if (!RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(email)) {
      emailError = 'Ingresa un email válido';
    }
    if (password.isEmpty) {
      passwordError = 'Ingresa una contraseña';
    } else if (password.length < 8) {
      passwordError = 'Debe tener al menos 8 caracteres';
    } else if (!RegExp(r'[A-Z]').hasMatch(password)) {
      passwordError = 'Debe incluir al menos una mayúscula';
    } else if (!RegExp(r'[0-9]').hasMatch(password)) {
      passwordError = 'Debe incluir al menos un número';
    }
    if (repeatPassword.isEmpty) {
      repeatPasswordError = 'Confirma tu contraseña';
    } else if (password != repeatPassword) {
      repeatPasswordError = 'Las contraseñas no coinciden';
    }
    setState(() {
      _usernameError = usernameError;
      _emailError = emailError;
      _passwordError = passwordError;
      _repeatPasswordError = repeatPasswordError;
      _error = null;
    });
    return [
      usernameError,
      emailError,
      passwordError,
      repeatPasswordError,
    ].every((error) => error == null);
  }

  void _clearError(String field) {
    setState(() {
      _error = null;
      switch (field) {
        case 'username':
          _usernameError = null;
          break;
        case 'email':
          _emailError = null;
          break;
        case 'password':
          _passwordError = null;
          _repeatPasswordError = null;
          break;
        case 'repeatPassword':
          _repeatPasswordError = null;
          break;
      }
    });
  }

  @override
  void dispose() {
    usernameController.dispose();
    emailController.dispose();
    passwordController.dispose();
    repeatPasswordController.dispose();
    super.dispose();
  }
}
