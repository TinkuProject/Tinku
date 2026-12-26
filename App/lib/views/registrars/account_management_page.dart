import 'package:tinkuapp/widgets/common/loaders/app_loader.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/enums.dart';
import '../../helpers/error_message_helper.dart';
import '../../helpers/role_utils.dart';
import '../../providers/user_provider.dart';
import '../../services/registrar_service.dart';
import '../../widgets/common/navigation/custom_app_bar.dart';

class AccountManagementPage extends StatefulWidget {
  const AccountManagementPage({super.key});
  @override
  State<AccountManagementPage> createState() => _AccountManagementPageState();
}

class _AccountManagementPageState extends State<AccountManagementPage> {
  late final RegistrarService service;
  List<dynamic> users = [];
  bool loading = true;
  String? error;
  @override
  void initState() {
    super.initState();
    service = RegistrarService(context.read<UserProvider>().authService);
    _load();
  }

  Future<void> _load() async {
    if (context.read<UserProvider>().user?.role != UserRole.master) {
      setState(() {
        error = 'Acceso reservado a máster';
        loading = false;
      });
      return;
    }
    try {
      final rows = await service.call('/users');
      if (mounted) {
        setState(() {
          users = rows;
          loading = false;
          error = null;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          users = [];
          loading = false;
          error = userFacingError(e);
        });
      }
    }
  }

  Future<void> _edit([Map<String, dynamic>? user]) async {
    final saved = await Navigator.push<bool>(
      context,
      MaterialPageRoute(
        builder: (_) => _AccountEditor(service: service, user: user),
      ),
    );
    if (saved == true && mounted) await _load();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: const CustomAppBar(title: 'Administrar cuentas'),
    body: loading
        ? const AppLoader(message: 'Cargando cuentas...')
        : ListView(
            padding: const EdgeInsets.all(16),
            children: [
              if (error != null)
                Text(
                  error!,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              if (context.watch<UserProvider>().user?.role ==
                  UserRole.master) ...[
                FilledButton.icon(
                  onPressed: () => _edit(),
                  icon: const Icon(Icons.person_add),
                  label: const Text('Crear cuenta'),
                ),
                const Text(
                  'Gestioná capacidades de los registradores desde Equipo de registradores.',
                ),
                for (final user in users)
                  Card(
                    child: ListTile(
                      title: Text(user['username']),
                      subtitle: Text(
                        '${user['email']}\n${getRoleLabel(userRoleFromString(user['role']))} · ${user['status']}',
                      ),
                      isThreeLine: true,
                      onTap: () => _edit(Map<String, dynamic>.from(user)),
                    ),
                  ),
              ],
            ],
          ),
  );
}

class _AccountEditor extends StatefulWidget {
  const _AccountEditor({required this.service, this.user});
  final RegistrarService service;
  final Map<String, dynamic>? user;
  @override
  State<_AccountEditor> createState() => _AccountEditorState();
}

class _AccountEditorState extends State<_AccountEditor> {
  final key = GlobalKey<FormState>();
  final username = TextEditingController(),
      email = TextEditingController(),
      password = TextEditingController();
  late String role, status;
  bool busy = false;
  String? error;
  @override
  void initState() {
    super.initState();
    role = widget.user?['role'] ?? 'user';
    status = widget.user?['status'] ?? 'active';
  }

  @override
  void dispose() {
    username.dispose();
    email.dispose();
    password.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (busy || !key.currentState!.validate()) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final user = widget.user;
      await widget.service.call(
        '/users${user == null ? '' : '/${user['id']}'}',
        method: user == null ? 'POST' : 'PUT',
        body: user == null
            ? {
                'username': username.text.trim(),
                'email': email.text.trim(),
                'password': password.text,
                'role': role,
              }
            : {
                if (role != user['role']) 'role': role,
                if (status != user['status']) 'status': status,
              },
      );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => error = userFacingError(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: CustomAppBar(
      title: widget.user == null ? 'Crear cuenta' : 'Cambiar acceso',
    ),
    body: Form(
      key: key,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (widget.user == null) ...[
            TextFormField(
              controller: username,
              enabled: !busy,
              maxLength: 20,
              decoration: const InputDecoration(labelText: 'Nombre de usuario'),
              validator: (v) =>
                  RegExp(r'^[a-zA-Z0-9_]{3,20}$').hasMatch(v?.trim() ?? '')
                  ? null
                  : 'Usá 3–20 letras, números o guion bajo',
            ),
            TextFormField(
              controller: email,
              enabled: !busy,
              keyboardType: TextInputType.emailAddress,
              decoration: const InputDecoration(labelText: 'Email'),
              validator: (v) =>
                  v?.contains('@') == true ? null : 'Ingresá un email válido',
            ),
            TextFormField(
              controller: password,
              enabled: !busy,
              obscureText: true,
              decoration: const InputDecoration(
                labelText: 'Contraseña inicial',
              ),
              validator: (v) =>
                  (v ?? '').length >= 8 &&
                      RegExp('[A-Z]').hasMatch(v!) &&
                      RegExp('[0-9]').hasMatch(v)
                  ? null
                  : 'Mínimo 8 caracteres, mayúscula y número',
            ),
          ] else
            Text(widget.user!['email']),
          DropdownButtonFormField<String>(
            initialValue: role,
            decoration: const InputDecoration(labelText: 'Perfil'),
            items: [
              for (final value in UserRole.values)
                DropdownMenuItem(
                  value: value.name,
                  child: Text(getRoleLabel(value)),
                ),
            ],
            onChanged: busy ? null : (value) => setState(() => role = value!),
          ),
          if (widget.user != null)
            DropdownButtonFormField<String>(
              initialValue: status,
              decoration: const InputDecoration(labelText: 'Estado'),
              items: [
                for (final value in UserStatus.values)
                  DropdownMenuItem(
                    value: value.name,
                    child: Text(
                      {
                        'active': 'Activo',
                        'inactive': 'Inactivo',
                        'suspended': 'Suspendido',
                        'deleted': 'Dado de baja',
                      }[value.name]!,
                    ),
                  ),
              ],
              onChanged: busy
                  ? null
                  : (value) => setState(() => status = value!),
            ),
          if (error != null)
            Text(
              error!,
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
          const SizedBox(height: 20),
          FilledButton(
            onPressed: busy ? null : _save,
            child: busy
                ? const AppLoader(
                    fullscreen: false,
                    compact: true,
                    message: 'Guardando cuenta...',
                  )
                : const Text('Guardar cuenta'),
          ),
        ],
      ),
    ),
  );
}
