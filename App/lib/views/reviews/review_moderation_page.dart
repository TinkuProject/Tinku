import 'package:tinkuapp/widgets/common/loaders/app_loader.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../providers/user_provider.dart';
import '../../services/review_service.dart';
import '../../widgets/reviews/review_reason_dialog.dart';
import '../../helpers/error_message_helper.dart';

class ReviewModerationPage extends StatefulWidget {
  const ReviewModerationPage({super.key});
  @override
  State<ReviewModerationPage> createState() => _ReviewModerationPageState();
}

class _ReviewModerationPageState extends State<ReviewModerationPage> {
  List<Map<String, dynamic>> rows = [];
  bool loading = true;
  bool hasMore = false;
  bool saving = false;
  String? error;
  late ReviewService service;
  @override
  void initState() {
    super.initState();
    service = ReviewService(context.read<UserProvider>().authService);
    load();
  }

  Future<void> load({bool append = false}) async {
    if (mounted) {
      setState(() {
        loading = true;
        error = null;
      });
    }
    try {
      final result = await service.moderationQueue(
        offset: append ? rows.length : 0,
      );
      if (mounted) {
        setState(() {
          rows = append ? [...rows, ...result] : result;
          hasMore = result.length == 50;
        });
      }
    } catch (e) {
      if (mounted) setState(() => error = userFacingError(e));
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> resolve(int id, String status) async {
    final reason = await askReviewReason(
      context,
      status == 'hidden' ? 'Ocultar reseña' : 'Publicar / restaurar reseña',
    );
    if (reason == null || !mounted) return;
    setState(() => saving = true);
    try {
      await service.moderate(id, status, reason);
      await load();
    } catch (e) {
      if (mounted) setState(() => error = userFacingError(e));
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Moderar reseñas')),
    body: loading
        ? const AppLoader(message: 'Cargando reseñas...')
        : AppLoader.refreshable(
            onRefresh: load,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (saving)
                  const AppLoader(
                    fullscreen: false,
                    compact: true,
                    message: 'Actualizando reseñas...',
                  ),
                const Text(
                  'Revisa las denuncias y registra el motivo de tu decisión. Las reseñas no se ocultan automáticamente al denunciarlas.',
                ),
                if (error != null)
                  Text(error!, style: const TextStyle(color: Colors.red)),
                if (rows.isEmpty)
                  const Padding(
                    padding: EdgeInsets.all(24),
                    child: Text('No hay reseñas pendientes u ocultas.'),
                  ),
                if (hasMore)
                  TextButton(
                    onPressed: saving ? null : () => load(append: true),
                    child: const Text('Cargar más'),
                  ),
                for (final row in rows)
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${row['entity_type']} #${row['entity_id']} · ${row['rating']} estrellas · ${row['status']}',
                          ),
                          Text(row['comment']?.toString() ?? 'Sin comentario'),
                          for (final report in (row['reports'] as List? ?? []))
                            Text('Denuncia: ${report['reason']}'),
                          Wrap(
                            spacing: 8,
                            children: [
                              TextButton(
                                onPressed: saving
                                    ? null
                                    : () => resolve(
                                        (row['id'] as num).toInt(),
                                        'visible',
                                      ),
                                child: const Text('Publicar / restaurar'),
                              ),
                              TextButton(
                                onPressed: saving
                                    ? null
                                    : () => resolve(
                                        (row['id'] as num).toInt(),
                                        'hidden',
                                      ),
                                child: const Text('Ocultar'),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
          ),
  );
}
