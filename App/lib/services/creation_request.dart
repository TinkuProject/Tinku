import 'dart:convert';
import 'package:image_picker/image_picker.dart';
import 'package:uuid/uuid.dart';

// Owned by the form. A retry keeps its key; a changed draft gets a new one.
class CreationRequest {
  CreationRequest({this.requestKey});
  final String? requestKey;
  final Map<String, String> _keys = {};

  Future<String> keyFor(Map<String, dynamic> data, List<XFile> files) async {
    if (requestKey != null) return requestKey!;
    final signature = jsonEncode({
      'data': data,
      'files': [
        for (final file in files)
          {
            'path': file.path,
            'name': file.name,
            'length': await file.length(),
            'modified': (await file.lastModified()).millisecondsSinceEpoch,
          },
      ],
    });
    return _keys.putIfAbsent(signature, () => const Uuid().v4());
  }
}
