import 'package:flutter_test/flutter_test.dart';
import 'package:tinkuapp/models/business_claim_request_model.dart';

void main() {
  Map<String, dynamic> claim() => {
        'id': 1,
        'business_id': 2,
        'user_id': 'claimant',
        'status': 'rejected',
        'created_at': '2026-12-01T12:00:00Z',
        'comment': 'Comentario del solicitante',
      };

  test('keeps the claimant comment and review response separate', () {
    final model = BusinessClaimRequestModel.fromJson({
      ...claim(),
      'review_comment': 'Falta documentación',
    });
    expect(model.comment, 'Comentario del solicitante');
    expect(model.reviewComment, 'Falta documentación');
    expect(model.toJson(), isNot(contains('review_comment')));
  });

  test('accepts legacy responses without a review comment', () {
    final model = BusinessClaimRequestModel.fromJson(claim());
    expect(model.reviewComment, isNull);
    expect(model.comment, 'Comentario del solicitante');
  });

  test('keeps the review response when the claimant comment is absent', () {
    final model = BusinessClaimRequestModel.fromJson({
      ...claim(),
      'comment': null,
      'review_comment': 'Otro reclamo fue aprobado para este negocio.',
    });
    expect(model.comment, isNull);
    expect(model.reviewComment, isNotEmpty);
  });
}
