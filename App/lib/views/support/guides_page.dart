import 'package:tinkuapp/widgets/common/loaders/app_loader.dart';
import 'dart:async';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../controllers/guides/guide_controller.dart';
import '../../models/guide_model.dart';
import '../../ui/themes/colors.dart';
import '../../widgets/common/navigation/custom_app_bar.dart';

class GuidesPage extends StatefulWidget {
  const GuidesPage({super.key});
  @override
  State<GuidesPage> createState() => _GuidesPageState();
}

class _GuidesPageState extends State<GuidesPage> {
  bool _launching = false;
  Future<void> _start(
    BuildContext context,
    GuideController controller,
    GuideDefinition guide,
    bool restart,
  ) async {
    if (_launching || !mounted || ModalRoute.of(context)?.isCurrent != true) {
      return;
    }
    setState(() => _launching = true);
    final route = ModalRoute.of(context);
    Navigator.of(context).pop();
    await route?.completed;
    await controller.start(guide, restart: restart);
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<GuideController>();
    final screen = ModalRoute.of(context)?.settings.arguments as String?;
    final available = controller.available;
    final guides = [
      ...available.where((g) => g.entryScreens.contains(screen)),
      ...available.where((g) => !g.entryScreens.contains(screen)),
    ];
    final relevantCount = guides
        .where((g) => g.entryScreens.contains(screen))
        .length;
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: const CustomAppBar(title: 'Recorridos de Tinku'),
      body: !controller.ready
          ? const AppLoader(message: 'Cargando recorridos...')
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                const Text(
                  'Aprende a tu ritmo',
                  style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 8),
                const Text(
                  'Elige un módulo. Puedes salir, continuar y repetirlo cuando quieras. Las guías no realizan compras, pagos ni cambios en tus datos.',
                ),
                const SizedBox(height: 16),
                for (
                  var guideIndex = 0;
                  guideIndex < guides.length;
                  guideIndex++
                ) ...[
                  if (screen != null && guideIndex == 0 && relevantCount > 0)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 8),
                      child: Text(
                        'Guías de esta sección',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                  if (screen != null && guideIndex == relevantCount)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 8),
                      child: Text(
                        'Otros recorridos',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                  _guideCard(controller, guides[guideIndex]),
                ],
              ],
            ),
    );
  }

  Widget _guideCard(GuideController controller, GuideDefinition guide) => Card(
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            guide.title,
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 6),
          Text(guide.summary),
          const SizedBox(height: 6),
          Text(
            '${controller.progressFor(guide).label} · ${guide.stepsFor(controller.role).length} pasos',
            style: const TextStyle(color: AppColors.darkBlue),
          ),
          Wrap(
            spacing: 8,
            children: [
              FilledButton(
                onPressed: _launching
                    ? null
                    : () =>
                          unawaited(_start(context, controller, guide, false)),
                child: Text(switch (controller.progressFor(guide).status) {
                  'in_progress' => 'Continuar',
                  'completed' => 'Repetir',
                  _ => 'Comenzar',
                }),
              ),
              if (controller.progressFor(guide).status == 'in_progress')
                TextButton(
                  onPressed: _launching
                      ? null
                      : () =>
                            unawaited(_start(context, controller, guide, true)),
                  child: const Text('Desde el inicio'),
                ),
            ],
          ),
        ],
      ),
    ),
  );
}
