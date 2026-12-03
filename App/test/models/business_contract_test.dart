import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:tinkuapp/models/business_model.dart';
import 'package:tinkuapp/models/media_policy.dart';
import 'package:tinkuapp/core/enums.dart';

dynamic materialize(dynamic value) {
  if (value is Map) {
    if (value['repeat'] is String && value['count'] is int) {
      return '${value['prefix'] ?? ''}${List.filled(value['count'] as int, value['repeat']).join()}${value['suffix'] ?? ''}';
    }
    return value.map((key, item) => MapEntry(key as String, materialize(item)));
  }
  return value;
}

void main() {
  final fixtures =
      jsonDecode(File('../contracts/business/fixtures.json').readAsStringSync())
          as Map<String, dynamic>;
  for (final entry in fixtures['cases'] as List) {
    final fixture = entry as Map<String, dynamic>;
    test('shared business validation: ${fixture['name']}', () {
      final input = <String, dynamic>{
        ...fixtures['base'] as Map<String, dynamic>,
        ...materialize(fixture['set'] ?? <String, dynamic>{})
            as Map<String, dynamic>,
      };
      for (final key in fixture['remove'] as List? ?? []) {
        input.remove(key);
      }
      expect(validateBusinessInput(input).isEmpty, fixture['valid']);
    });
  }

  test('business input model preserves its payload and enum serialization', () {
    final input = BusinessCreateInput.fromJson(
      fixtures['base'] as Map<String, dynamic>,
    );
    expect(input.businessType, BusinessType.business);
    final payload = input.toJson();
    expect(payload, containsPair('business_type', 'business'));
    expect(payload['location'], fixtures['base']['location']);
    expect(validateBusinessInput(payload), isEmpty);

    final business = BusinessModel(
      id: 1,
      categoryId: input.categoryId,
      ownerId: 'owner',
      name: input.name,
      description: input.description,
      businessType: input.businessType,
      address: input.address,
      latitude: input.location.latitude,
      longitude: input.location.longitude,
      validated: false,
      status: BusinessStatus.pending,
    );
    expect(business.toJson(), containsPair('owner_id', 'owner'));
    expect(business.toJson(), containsPair('validated', false));
    expect(business.toJson(), containsPair('status', 'pending'));
    expect(validateBusinessInput(business.toJson()), isEmpty);
  });

  test('partial validation does not require unchanged fields', () {
    expect(validateBusinessInput({'name': 'Updated'}, partial: true), isEmpty);
    expect(validateBusinessInput({'nit': '1' * 21}, partial: true), isNotEmpty);
  });

  test('native upload policy matches its common source', () {
    final policy = jsonDecode(
      File('../contracts/media/policy.json').readAsStringSync(),
    );
    expect(UploadPolicy.maxFiles, policy['maxFiles']);
    expect(UploadPolicy.maxTotalBytes, policy['maxTotalBytes']);
    expect(
      UploadPolicy.maxImageOriginalBytes,
      policy['image']['maxOriginalBytes'],
    );
    expect(UploadPolicy.maxImageUploadBytes, policy['image']['maxUploadBytes']);
    expect(UploadPolicy.outputDimension, policy['image']['outputDimension']);
    expect(
      UploadPolicy.clientJpegQuality,
      policy['image']['clientJpegQuality'],
    );
    expect(
      UploadPolicy.imageExtensions,
      unorderedEquals(policy['image']['nativeExtensions']),
    );
    expect(UploadPolicy.maxFilesFor('payment'), 1);
    expect(UploadPolicy.maxFilesFor('user'), 1);
    expect(UploadPolicy.maxFilesFor('business'), 6);
  });
}
