import 'package:tinkuapp/widgets/common/loaders/app_loader.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../providers/user_provider.dart';
import '../../services/notification_service.dart';
import '../../helpers/error_message_helper.dart';

class ReminderPreferencesPage extends StatefulWidget {
  const ReminderPreferencesPage({super.key});
  @override
  State<ReminderPreferencesPage> createState() =>
      _ReminderPreferencesPageState();
}

class _ReminderPreferencesPageState extends State<ReminderPreferencesPage> {
  Map<String, bool>? preferences;
  bool saving = false;
  String? error;
  late NotificationService service;
  static const labels = {
    'event_reminders': 'Eventos reservados · durante las 24 horas previas',
    'pickup_reminders':
        'Pedidos listos · durante las 2 horas previas al vencimiento',
    'subscription_reminders':
        'Suscripción vigente · durante los 3 días previos al final',
  };
  @override
  void initState() {
    super.initState();
    service = NotificationService(context.read<UserProvider>().authService);
    load();
  }

  Future<void> load() async {
    setState(() => error = null);
    try {
      final result = await service.getReminderPreferences();
      if (mounted) setState(() => preferences = result);
    } catch (e) {
      if (mounted) setState(() => error = userFacingError(e));
    }
  }

  Future<void> save() async {
    setState(() => saving = true);
    try {
      await service.saveReminderPreferences(preferences!);
      if (mounted) Navigator.pop(context);
    } catch (e) {
      if (mounted) setState(() => error = userFacingError(e));
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Recordatorios')),
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text(
          'Recibe avisos de tus próximas actividades. Se envía como máximo un recordatorio por fecha de actividad y hasta cinco en 24 horas. Las notificaciones operativas de compras y pagos siguen activas.',
        ),
        if (error != null)
          Text(
            error!,
            style: TextStyle(color: Theme.of(context).colorScheme.error),
          ),
        if (preferences == null)
          error == null
              ? const AppLoader(message: 'Cargando preferencias...')
              : TextButton(onPressed: load, child: const Text('Reintentar')),
        if (preferences != null) ...[
          for (final entry in labels.entries)
            SwitchListTile(
              title: Text(entry.value),
              value: preferences![entry.key] ?? true,
              onChanged: saving
                  ? null
                  : (value) => setState(() => preferences![entry.key] = value),
            ),
          FilledButton(
            onPressed: saving ? null : save,
            child: saving
                ? const AppLoader(
                    fullscreen: false,
                    compact: true,
                    message: 'Guardando preferencias...',
                  )
                : const Text('Guardar preferencias'),
          ),
        ],
      ],
    ),
  );
}
