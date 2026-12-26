import 'package:tinkuapp/widgets/common/loaders/app_loader.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/enums.dart';
import '../../helpers/error_message_helper.dart';
import '../../models/access_policy.dart';
import '../../providers/user_provider.dart';
import '../../services/registrar_service.dart';
import '../../widgets/common/navigation/custom_app_bar.dart';

class RegistrarTeamPage extends StatefulWidget {
  const RegistrarTeamPage({super.key});
  @override
  State<RegistrarTeamPage> createState() => _RegistrarTeamPageState();
}

class _RegistrarTeamPageState extends State<RegistrarTeamPage> {
  late final RegistrarService service;
  List<dynamic> rows = [], managers = [];
  String? error;
  bool loading = true, busy = false;
  bool get master => context.read<UserProvider>().user?.role == UserRole.master;
  @override
  void initState() {
    super.initState();
    service = RegistrarService(context.read<UserProvider>().authService);
    _load();
  }

  Future<void> _load() async {
    try {
      final data = await service.call('/registrars');
      final leaders = master ? await service.call('/registrars/managers') : [];
      if (mounted) {
        setState(() {
          rows = data;
          error = null;
          managers = leaders;
          loading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          rows = [];
          error = userFacingError(e);
          loading = false;
        });
      }
    }
  }

  Future<void> _edit([Map<String, dynamic>? member]) async {
    if (busy) return;
    setState(() => busy = true);
    final result = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => _RegistrarForm(
          service: service,
          member: member,
          managers: managers,
          master: master,
        ),
      ),
    );
    if (result == true) await _load();
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: const CustomAppBar(title: 'Equipo de registradores'),
    body: loading
        ? const AppLoader(message: 'Cargando equipo...')
        : AppLoader.refreshable(
            onRefresh: _load,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                const Text(
                  'Asigná capacidades de captación. El registrador no tiene permisos administrativos ni financieros.',
                ),
                if (error != null)
                  Text(
                    error!,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
                const SizedBox(height: 12),
                FilledButton.icon(
                  onPressed: busy ? null : () => _edit(),
                  icon: const Icon(Icons.person_add),
                  label: const Text('Nuevo registrador'),
                ),
                if (master)
                  OutlinedButton(
                    onPressed: () =>
                        Navigator.pushNamed(context, '/manageAccounts'),
                    child: const Text('Administrar todas las cuentas'),
                  ),
                if (rows.isEmpty)
                  const Padding(
                    padding: EdgeInsets.all(16),
                    child: Text('No hay registradores en tu equipo.'),
                  ),
                for (final member in rows)
                  Card(
                    child: ListTile(
                      title: Text(member['username']),
                      subtitle: Text(
                        '${member['email']}\n${member['status'] == 'active' ? 'Activo' : 'Suspendido'} · ${member['assigned_count']} fichas',
                      ),
                      isThreeLine: true,
                      trailing: const Icon(Icons.manage_accounts),
                      onTap: busy
                          ? null
                          : () => _edit(Map<String, dynamic>.from(member)),
                    ),
                  ),
              ],
            ),
          ),
  );
}

class _RegistrarForm extends StatefulWidget {
  const _RegistrarForm({
    required this.service,
    this.member,
    required this.managers,
    required this.master,
  });
  final RegistrarService service;
  final Map<String, dynamic>? member;
  final List<dynamic> managers;
  final bool master;
  @override
  State<_RegistrarForm> createState() => _RegistrarFormState();
}

class _RegistrarFormState extends State<_RegistrarForm> {
  final key = GlobalKey<FormState>();
  final username = TextEditingController(),
      email = TextEditingController(),
      password = TextEditingController();
  late final Set<String> capabilities;
  String? managerId, error;
  late String status;
  bool busy = false;
  @override
  void initState() {
    super.initState();
    capabilities = Set<String>.from(
      widget.member?['capabilities'] ?? AccessPolicy.defaults,
    );
    managerId = widget.member?['manager_id'];
    status = widget.member?['status'] == 'active' ? 'active' : 'suspended';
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
      final id = widget.member?['id'];
      final body = <String, dynamic>{
        'capabilities': capabilities.toList(),
        if (widget.master && managerId != null) 'manager_id': managerId,
        if (id != null) 'status': status,
        if (id == null) ...{
          'username': username.text.trim(),
          'email': email.text.trim(),
          'password': password.text,
        },
      };
      await widget.service.call(
        '/registrars${id == null ? '' : '/$id'}',
        method: id == null ? 'POST' : 'PATCH',
        body: body,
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
      title: widget.member == null ? 'Nuevo registrador' : 'Gestionar acceso',
    ),
    body: Form(
      key: key,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (widget.member == null) ...[
            TextFormField(
              controller: username,
              enabled: !busy,
              decoration: const InputDecoration(labelText: 'Nombre de usuario'),
              maxLength: 20,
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
              autofillHints: const [AutofillHints.newPassword],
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
            const Text(
              'Recomendá cambiar la contraseña después del primer ingreso.',
            ),
          ] else
            Text(widget.member!['email']),
          const SizedBox(height: 16),
          const Text(
            'Capacidades de captación',
            style: TextStyle(fontWeight: FontWeight.bold),
          ),
          for (final entry in AccessPolicy.capabilities.entries)
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(entry.value),
              subtitle: AccessPolicy.required.contains(entry.key)
                  ? const Text('Capacidad base')
                  : null,
              value: capabilities.contains(entry.key),
              onChanged: busy || AccessPolicy.required.contains(entry.key)
                  ? null
                  : (value) => setState(() {
                      if (value == true) {
                        capabilities.add(entry.key);
                      } else {
                        capabilities.remove(entry.key);
                      }
                    }),
            ),
          if (widget.master)
            DropdownButtonFormField<String>(
              initialValue: widget.managers.any((m) => m['id'] == managerId)
                  ? managerId
                  : null,
              isExpanded: true,
              decoration: const InputDecoration(
                labelText: 'Responsable (sin selección: mi equipo)',
              ),
              items: [
                for (final manager in widget.managers)
                  DropdownMenuItem(
                    value: manager['id'] as String,
                    child: Text(manager['username']),
                  ),
              ],
              onChanged: busy
                  ? null
                  : (value) => setState(() => managerId = value),
            ),
          if (widget.member != null)
            DropdownButtonFormField<String>(
              initialValue: status,
              decoration: const InputDecoration(labelText: 'Estado'),
              items: const [
                DropdownMenuItem(value: 'active', child: Text('Activo')),
                DropdownMenuItem(value: 'suspended', child: Text('Suspendido')),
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
                    message: 'Guardando acceso...',
                  )
                : const Text('Guardar acceso'),
          ),
        ],
      ),
    ),
  );
}
