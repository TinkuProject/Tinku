import 'guides_catalog.dart';

class GuideStep {
  GuideStep(Map<String, dynamic> data)
    : id = data['id'] as String,
      screen = data['screen'] as String,
      target = data['target'] as String,
      title = data['title'] as String,
      body = data['body'] as String,
      unavailableBody = data['unavailableBody'] as String?,
      roles = (data['roles'] as List?)?.cast<String>(),
      interactive = data['interactive'] == true;
  final String id, screen, target, title, body;
  final String? unavailableBody;
  final List<String>? roles;
  final bool interactive;
  String get targetId => '$screen.$target';
}

class GuideDefinition {
  GuideDefinition(Map<String, dynamic> data)
    : id = data['id'] as String,
      version = (data['platforms']['app']['version'] ?? data['version']) as int,
      title = data['title'] as String,
      summary = data['summary'] as String,
      roles = (data['platforms']['app']['roles'] as List).cast<String>(),
      entryScreens =
          ((data['platforms']['app']['entryScreens'] as List?) ??
                  [data['platforms']['app']['steps'][0]['screen']])
              .cast<String>(),
      steps = (data['platforms']['app']['steps'] as List)
          .map((step) => GuideStep(Map<String, dynamic>.from(step)))
          .toList(growable: false);
  final String id, title, summary;
  final int version;
  final List<String> roles;
  final List<String> entryScreens;
  final List<GuideStep> steps;
  List<GuideStep> stepsFor(String role) => steps
      .where((step) => step.roles == null || step.roles!.contains(role))
      .toList(growable: false);
}

final appGuides = (guidesCatalogData['guides'] as List)
    .where((data) => (data['platforms'] as Map).containsKey('app'))
    .map((data) => GuideDefinition(Map<String, dynamic>.from(data)))
    .toList(growable: false);

class GuideProgress {
  const GuideProgress({this.status = 'not_started', this.stepId});
  final String status;
  final String? stepId;
  factory GuideProgress.fromJson(Map<String, dynamic> data) => GuideProgress(
    status: {'in_progress', 'completed'}.contains(data['status'])
        ? data['status'] as String
        : 'not_started',
    stepId: data['stepId'] is String ? data['stepId'] as String : null,
  );
  Map<String, dynamic> toJson() => {'status': status, 'stepId': stepId};
  String get label => switch (status) {
    'in_progress' => 'En curso',
    'completed' => 'Completado',
    _ => 'Sin comenzar',
  };
}
