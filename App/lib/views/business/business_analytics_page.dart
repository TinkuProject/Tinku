import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import '../../controllers/business/business_analytics_controller.dart';
import '../../core/enums.dart';
import '../../models/analytics_policy.dart';
import '../../models/business_analytics_model.dart';
import '../../models/business_model.dart';
import '../../providers/user_provider.dart';
import '../../services/business_analytics_service.dart';
import '../../ui/themes/colors.dart';
import '../../widgets/common/loaders/app_loader.dart';
import '../../widgets/common/navigation/custom_app_bar.dart';

class BusinessAnalyticsPage extends StatelessWidget {
  final BusinessModel business;
  const BusinessAnalyticsPage({super.key, required this.business});

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<UserProvider>();
    final user = provider.user;
    final privileged =
        user?.role == UserRole.admin || user?.role == UserRole.master;
    if (user == null ||
        (!privileged &&
            (user.role != UserRole.partner || user.id != business.ownerId))) {
      return const Scaffold(
        appBar: CustomAppBar(title: 'Estadísticas'),
        body: Center(
          child: Padding(
            padding: EdgeInsets.all(24),
            child: Text(
              'Iniciá sesión con la cuenta que administra el negocio.',
            ),
          ),
        ),
      );
    }
    return ChangeNotifierProvider(
      key: ValueKey('${user.id}:${user.role}:${business.id}'),
      create: (_) => BusinessAnalyticsController(
        BusinessAnalyticsService(provider.authService),
        business.id,
      )..load(),
      child: const _AnalyticsView(),
    );
  }
}

String _date(String day) =>
    DateFormat('dd/MM/yyyy').format(DateTime.parse(day));
final _numbers = NumberFormat.decimalPattern('es_BO');

class _AnalyticsView extends StatefulWidget {
  const _AnalyticsView();
  @override
  State<_AnalyticsView> createState() => _AnalyticsViewState();
}

class _AnalyticsViewState extends State<_AnalyticsView> {
  String metric = 'detail_open';

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<BusinessAnalyticsController>();
    final report = controller.report;
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: const CustomAppBar(title: 'Estadísticas'),
      body: AppLoader.refreshable(
        onRefresh: controller.load,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(16),
          children: [
            Text(
              'Estadísticas del negocio',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final days in AnalyticsPolicy.periods)
                  ChoiceChip(
                    label: Text('$days días'),
                    selected: days == controller.days,
                    onSelected: (_) => controller.load(period: days),
                  ),
              ],
            ),
            const SizedBox(height: 16),
            if (controller.loading)
              const AppLoader(message: 'Cargando estadísticas...')
            else if (controller.error != null) ...[
              Text(
                controller.error!,
                style: const TextStyle(color: AppColors.textPrimary),
              ),
              const SizedBox(height: 12),
              OutlinedButton(
                onPressed: controller.load,
                child: const Text('Reintentar'),
              ),
            ] else if (report != null) ...[
              Text(report.name, style: Theme.of(context).textTheme.titleLarge),
              const SizedBox(height: 8),
              Text(
                '${_date(report.period['start'])} – ${_date(report.period['end'])} · UTC',
              ),
              const SizedBox(height: 4),
              Text(
                'Comparado con ${_date(report.period['previous_start'])} – '
                '${_date(report.period['previous_end'])}. Hoy es un día parcial.',
              ),
              const SizedBox(height: 16),
              if (report.totals.values.every((count) => count == 0))
                const Padding(
                  padding: EdgeInsets.only(bottom: 16),
                  child: Text(
                    'Todavía no hay actividad registrada en este período.',
                  ),
                ),
              LayoutBuilder(
                builder: (context, constraints) {
                  final single =
                      constraints.maxWidth < 400 ||
                      MediaQuery.textScalerOf(context).scale(1) > 1.4;
                  final width = single
                      ? constraints.maxWidth
                      : (constraints.maxWidth - 12) / 2;
                  return Wrap(
                    spacing: 12,
                    runSpacing: 12,
                    children: [
                      for (final entry in AnalyticsPolicy.metrics.entries)
                        SizedBox(
                          width: width,
                          child: _MetricTile(
                            title: entry.value,
                            value: report.totals[entry.key] ?? 0,
                            comparison: Map<String, dynamic>.from(
                              report.comparison[entry.key],
                            ),
                          ),
                        ),
                    ],
                  );
                },
              ),
              const SizedBox(height: 24),
              Text(
                'Actividad diaria',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: metric,
                isExpanded: true,
                decoration: const InputDecoration(
                  labelText: 'Métrica del gráfico',
                  border: OutlineInputBorder(),
                ),
                items: [
                  for (final entry in AnalyticsPolicy.metrics.entries)
                    DropdownMenuItem(
                      value: entry.key,
                      child: Text(entry.value, overflow: TextOverflow.ellipsis),
                    ),
                ],
                onChanged: (value) {
                  if (value != null) setState(() => metric = value);
                },
              ),
              const SizedBox(height: 16),
              _DailyChart(report: report, metric: metric),
              const SizedBox(height: 8),
              const Text('Deslizá horizontalmente para ver todos los días.'),
              const SizedBox(height: 24),
              const Text(AnalyticsPolicy.notice),
              const SizedBox(height: 12),
              if (report.period['breakdown_since'] != null)
                Text(
                  'Separación de fichas y productos disponible desde '
                  '${_date(report.period['breakdown_since'])} (UTC); ese día puede ser parcial.',
                ),
              const SizedBox(height: 8),
              const Text(
                'Pedidos entregados: pedidos creados en el período que actualmente '
                'figuran como entregados. El período anterior puede cambiar cuando se entregan pedidos pendientes.',
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _MetricTile extends StatelessWidget {
  final String title;
  final int value;
  final Map<String, dynamic> comparison;
  const _MetricTile({
    required this.title,
    required this.value,
    required this.comparison,
  });

  @override
  Widget build(BuildContext context) {
    final delta = (comparison['difference'] as num).toInt();
    final percent = comparison['percent'];
    final change = '${delta > 0 ? '+' : ''}${_numbers.format(delta)}';
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: const TextStyle(color: AppColors.textSecondary)),
          const SizedBox(height: 8),
          Text(
            _numbers.format(value),
            style: const TextStyle(
              color: AppColors.darkBlue,
              fontSize: 28,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            percent == null
                ? '$change · sin base porcentual anterior'
                : '$change (${percent > 0 ? '+' : ''}${_numbers.format(percent)}%) vs. período anterior',
            style: const TextStyle(color: AppColors.textSecondary),
          ),
        ],
      ),
    );
  }
}

class _DailyChart extends StatelessWidget {
  final BusinessAnalyticsModel report;
  final String metric;
  const _DailyChart({required this.report, required this.metric});

  @override
  Widget build(BuildContext context) {
    final peak = report.daily.fold<num>(
      1,
      (max, row) => (row[metric] as num) > max ? row[metric] : max,
    );
    final scale = MediaQuery.textScalerOf(context).scale(1);
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          for (final row in report.daily)
            Semantics(
              label:
                  '${_date(row['day'])}, ${AnalyticsPolicy.metrics[metric]}: ${row[metric]}',
              excludeSemantics: true,
              child: SizedBox(
                width: 64 * scale.clamp(1, 2),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 6),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        _numbers.format(row[metric]),
                        textAlign: TextAlign.center,
                      ),
                      const SizedBox(height: 6),
                      SizedBox(
                        height: 100,
                        child: Align(
                          alignment: Alignment.bottomCenter,
                          child: Container(
                            width: 24,
                            height: 100 * (row[metric] as num) / peak,
                            decoration: BoxDecoration(
                              color: AppColors.mediumBlue,
                              borderRadius: BorderRadius.circular(4),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        DateFormat('dd/MM').format(DateTime.parse(row['day'])),
                        textAlign: TextAlign.center,
                      ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
