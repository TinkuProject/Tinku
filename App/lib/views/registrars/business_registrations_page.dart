import 'package:tinkuapp/widgets/common/loaders/app_loader.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../helpers/error_message_helper.dart';
import '../../models/access_policy.dart';
import '../../providers/user_provider.dart';
import '../../services/registrar_service.dart';
import '../../widgets/common/navigation/custom_app_bar.dart';
import '../business/business_form.dart';
import '../../models/public_entity_link.dart';
import '../../widgets/common/public_entity_share_button.dart';

class BusinessRegistrationsPage extends StatefulWidget {
  const BusinessRegistrationsPage({super.key});
  @override
  State<BusinessRegistrationsPage> createState() =>
      _BusinessRegistrationsPageState();
}

class _BusinessRegistrationsPageState extends State<BusinessRegistrationsPage> {
  late final RegistrarService service;
  Map<String, dynamic>? access, detail;
  List<dynamic> rows = [], team = [];
  Map<int, String> categoryNames = {};
  int? cursor;
  String? error, assignedTo;
  bool busy = false, loading = true;
  int requestSequence = 0;
  final comment = TextEditingController();
  bool get worker => access?['role'] == 'registrar';
  bool can(String code) =>
      (access?['capabilities'] as List? ?? []).contains(code);
  @override
  void initState() {
    super.initState();
    service = RegistrarService(context.read<UserProvider>().authService);
    _load();
  }

  @override
  void dispose() {
    comment.dispose();
    super.dispose();
  }

  Future<void> _load({int? openId}) async {
    try {
      final permissions = Map<String, dynamic>.from(
        await service.call('/registrars/me'),
      );
      final page = await service.call('/business-registrations');
      final members = permissions['role'] == 'registrar'
          ? []
          : await service.call('/registrars');
      final categories = await service.call('/categories') as List;
      if (!mounted) return;
      setState(() {
        access = permissions;
        rows = page['items'];
        cursor = page['next_cursor'];
        team = members;
        categoryNames = {
          for (final category in categories)
            category['id'] as int: category['name'] as String,
        };
        loading = false;
      });
      if (openId != null) await _open(openId);
    } catch (e) {
      if (mounted) {
        setState(() {
          error = userFacingError(e);
          loading = false;
          access = null;
          detail = null;
          rows = [];
        });
      }
    }
  }

  Future<void> _run(Future<void> Function() work) async {
    if (busy) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await work();
    } catch (e) {
      if (mounted) setState(() => error = userFacingError(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _open(int id) async {
    final current = ++requestSequence;
    final row = Map<String, dynamic>.from(
      await service.call('/business-registrations/$id'),
    );
    if (!mounted || current != requestSequence) return;
    setState(() {
      detail = row;
      assignedTo = row['assigned_to'];
      comment.clear();
    });
  }

  Future<void> _edit({String type = 'business', bool existing = false}) async {
    final saved = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => BusinessFormPage(
          type: existing ? detail!['data']['business_type'] : type,
          capture: true,
          registration: existing ? detail : null,
        ),
      ),
    );
    if (saved == true && mounted) {
      await _load(openId: existing ? detail!['id'] as int : null);
    }
  }

  Future<void> _command(String path, Map<String, dynamic> body) async {
    final id = detail!['id'] as int;
    await service.call(
      '/business-registrations/$id/$path',
      method: path == 'assignment' ? 'PATCH' : 'POST',
      body: body,
    );
    await _load(openId: id);
  }

  Future<void> _attach() async {
    final files = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'pdf'],
    );
    final file = files?.files.single;
    if (file?.path == null) return;
    await service.evidence(detail!['id'], XFile(file!.path!));
    await _open(detail!['id']);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: const CustomAppBar(title: 'Fichas de captación'),
      body: loading
          ? const AppLoader(message: 'Cargando fichas...')
          : AppLoader.refreshable(
              onRefresh: () => _run(() => _load()),
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  const Text(
                    'La ficha requiere revisión antes de publicarse. La carga no te convierte en dueño del negocio ni debita tu saldo.',
                  ),
                  const SizedBox(height: 12),
                  if (error != null)
                    Semantics(
                      liveRegion: true,
                      child: Text(
                        error!,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.error,
                        ),
                      ),
                    ),
                  if (busy) const AppLoader(fullscreen: false, compact: true),
                  if (access == null)
                    OutlinedButton(
                      onPressed: busy ? null : () => _run(() => _load()),
                      child: const Text('Reintentar'),
                    ),
                  if (worker && can('registration.create'))
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        FilledButton.icon(
                          onPressed: busy ? null : () => _run(() => _edit()),
                          icon: const Icon(Icons.storefront),
                          label: const Text('Nuevo negocio'),
                        ),
                        OutlinedButton.icon(
                          onPressed: busy
                              ? null
                              : () => _run(() => _edit(type: 'service')),
                          icon: const Icon(Icons.handyman),
                          label: const Text('Nuevo servicio'),
                        ),
                      ],
                    ),
                  if (rows.isEmpty && access != null)
                    const Padding(
                      padding: EdgeInsets.all(16),
                      child: Text('No hay fichas asignadas.'),
                    ),
                  for (final row in rows)
                    Card(
                      child: ListTile(
                        title: Text(row['data']['name']),
                        subtitle: Text(
                          '${AccessPolicy.statuses[row['status']]} · ${row['assigned_name']}\n${row['data']['address']}',
                        ),
                        isThreeLine: true,
                        onTap: busy ? null : () => _run(() => _open(row['id'])),
                        trailing: const Icon(Icons.chevron_right),
                      ),
                    ),
                  if (cursor != null)
                    OutlinedButton(
                      onPressed: busy
                          ? null
                          : () => _run(() async {
                              final page = await service.call(
                                '/business-registrations?before=$cursor',
                              );
                              if (mounted) {
                                setState(() {
                                  rows = [...rows, ...page['items']];
                                  cursor = page['next_cursor'];
                                });
                              }
                            }),
                      child: const Text('Ver más fichas'),
                    ),
                  if (detail != null) ..._detail(),
                ],
              ),
            ),
    );
  }

  List<Widget> _detail() {
    final row = detail!, data = row['data'] as Map;
    final details = row['details'] as Map;
    return [
      const Divider(height: 32),
      Text(
        '${data['name']} · ${AccessPolicy.statuses[row['status']]}',
        style: Theme.of(context).textTheme.titleLarge,
      ),
      const SizedBox(height: 12),
      Text(data['description'] ?? ''),
      Text(
        'Categoría: ${categoryNames[data['category_id']] ?? 'No disponible'}',
      ),
      Text(data['address'] ?? ''),
      if (row['status'] == 'approved' && row['business_id'] != null)
        Row(
          children: [
            const Expanded(child: Text('Enlace y QR de la ficha publicada')),
            PublicEntityShareButton(
              link: PublicEntityLink('business', row['business_id'] as int),
              title: data['name'] as String,
            ),
          ],
        ),
      OutlinedButton.icon(
        onPressed: busy
            ? null
            : () => _run(() async {
                final location = data['location'];
                if (!await launchUrl(
                  Uri.parse(
                    'https://www.google.com/maps/search/?api=1&query=${location['latitude']},${location['longitude']}',
                  ),
                  mode: LaunchMode.externalApplication,
                )) {
                  throw Exception('No se pudo abrir el mapa');
                }
              }),
        icon: const Icon(Icons.map_outlined),
        label: const Text('Ver ubicación en el mapa'),
      ),
      for (final entry in {
        'NIT': data['nit'],
        'Teléfono': data['phone'],
        'Email': data['email'],
        'Sitio web': data['website'],
      }.entries)
        if (entry.value != null && entry.value != '')
          Text('${entry.key}: ${entry.value}'),
      if (row['review_comment'] != null)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Text('Última revisión: ${row['review_comment']}'),
        ),
      Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (final photo in row['photos'])
            Image.network(
              photo['url'],
              width: 140,
              height: 110,
              fit: BoxFit.cover,
              errorBuilder: (_, error, stack) => const Icon(Icons.broken_image),
            ),
        ],
      ),
      const SizedBox(height: 12),
      const Text('Horarios', style: TextStyle(fontWeight: FontWeight.bold)),
      for (final hour in details['hours'])
        Text(
          '${_days[hour['week_day']] ?? hour['week_day']}: ${hour['start_time']}–${hour['end_time']}',
        ),
      for (final social in details['socials'])
        Text('${social['platform']}: ${social['url']}'),
      const SizedBox(height: 16),
      const Text(
        'Documentación privada (opcional)',
        style: TextStyle(fontWeight: FontWeight.bold),
      ),
      for (final asset in row['evidence'])
        OutlinedButton.icon(
          onPressed: busy
              ? null
              : () => _run(() async {
                  final result = await service.call(
                    '/business-registrations/${row['id']}/evidence/${asset['id']}',
                  );
                  if (!await launchUrl(
                    Uri.parse(result['url']),
                    mode: LaunchMode.externalApplication,
                  )) {
                    throw Exception('No se pudo abrir el documento');
                  }
                }),
          icon: const Icon(Icons.description_outlined),
          label: const Text('Ver documento'),
        ),
      if (row['status'] != 'submitted' &&
          (!worker || can('registration.attach_evidence')))
        OutlinedButton.icon(
          onPressed: busy ? null : () => _run(_attach),
          icon: const Icon(Icons.attach_file),
          label: const Text('Adjuntar imagen o PDF'),
        ),
      if (worker &&
          row['status'] != 'submitted' &&
          can('registration.edit_assigned'))
        OutlinedButton.icon(
          onPressed: busy ? null : () => _run(() => _edit(existing: true)),
          icon: const Icon(Icons.edit_outlined),
          label: const Text('Editar borrador'),
        ),
      if (worker &&
          ['draft', 'rejected'].contains(row['status']) &&
          can('registration.submit'))
        FilledButton(
          onPressed: busy
              ? null
              : () =>
                    _run(() => _command('submit', {'version': row['version']})),
          child: const Text('Enviar a revisión'),
        ),
      if (!worker && row['status'] == 'submitted') ...[
        TextField(
          controller: comment,
          maxLength: 500,
          maxLines: 3,
          enabled: !busy,
          decoration: const InputDecoration(
            labelText: 'Comentario de revisión *',
          ),
        ),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            FilledButton(
              onPressed: busy ? null : () => _run(() => _review(true)),
              child: const Text('Aprobar y publicar'),
            ),
            OutlinedButton(
              onPressed: busy ? null : () => _run(() => _review(false)),
              child: const Text('Devolver para corregir'),
            ),
          ],
        ),
      ],
      if (!worker) ...[
        if (row['business_id'] != null)
          OutlinedButton(
            onPressed: busy
                ? null
                : () => _run(() async {
                    final accepted = await showDialog<bool>(
                      context: context,
                      builder: (dialogContext) => AlertDialog(
                        title: const Text('Recuperar ficha publicada'),
                        content: const Text(
                          'Se reemplazará el borrador por la ficha publicada actual. El negocio publicado no cambia.',
                        ),
                        actions: [
                          TextButton(
                            onPressed: () =>
                                Navigator.pop(dialogContext, false),
                            child: const Text('Cancelar'),
                          ),
                          FilledButton(
                            onPressed: () => Navigator.pop(dialogContext, true),
                            child: const Text('Recuperar'),
                          ),
                        ],
                      ),
                    );
                    if (accepted == true) {
                      await _command('sync-published', {
                        'version': row['version'],
                      });
                    }
                  }),
            child: const Text('Recuperar ficha publicada como borrador'),
          ),
        const SizedBox(height: 16),
        DropdownButtonFormField<String>(
          initialValue:
              team.any(
                (member) =>
                    member['id'] == assignedTo && member['status'] == 'active',
              )
              ? assignedTo
              : null,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'Responsable de carga'),
          items: [
            for (final member in team)
              if (member['status'] == 'active')
                DropdownMenuItem(
                  value: member['id'] as String,
                  child: Text(member['username']),
                ),
          ],
          onChanged: busy
              ? null
              : (value) => setState(() => assignedTo = value),
        ),
        OutlinedButton(
          onPressed:
              busy || assignedTo == null || assignedTo == row['assigned_to']
              ? null
              : () => _run(
                  () => _command('assignment', {
                    'version': row['version'],
                    'assigned_to': assignedTo,
                  }),
                ),
          child: const Text('Reasignar ficha'),
        ),
      ],
    ];
  }

  Future<void> _review(bool approved) async {
    if (comment.text.trim().isEmpty) {
      throw Exception('Escribí un comentario de revisión');
    }
    await _command('review', {
      'version': detail!['version'],
      'approved': approved,
      'comment': comment.text.trim(),
    });
  }
}

const _days = {
  'monday': 'Lunes',
  'tuesday': 'Martes',
  'wednesday': 'Miércoles',
  'thursday': 'Jueves',
  'friday': 'Viernes',
  'saturday': 'Sábado',
  'sunday': 'Domingo',
};
