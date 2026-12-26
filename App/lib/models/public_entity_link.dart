import 'public_links_policy.dart';

class PublicEntityLink {
  final String type;
  final int id;

  const PublicEntityLink(this.type, this.id);

  Uri get uri => Uri.parse(
    '${PublicLinksPolicy.webOrigin}/${PublicLinksPolicy.pathPrefix}/$type/$id',
  );

  static PublicEntityLink? parse(Uri uri) {
    if (uri.userInfo.isNotEmpty || uri.hasPort) return null;
    final List<String> parts;
    if (uri.scheme == 'https' && uri.origin == PublicLinksPolicy.webOrigin) {
      parts = uri.pathSegments;
    } else if (uri.scheme == PublicLinksPolicy.scheme &&
        uri.host == PublicLinksPolicy.pathPrefix) {
      parts = [uri.host, ...uri.pathSegments];
    } else {
      return null;
    }
    if (parts.length != 3 ||
        parts.first != PublicLinksPolicy.pathPrefix ||
        !PublicLinksPolicy.entities.containsKey(parts[1]) ||
        !RegExp(r'^[1-9]\d*$').hasMatch(parts[2])) {
      return null;
    }
    final id = int.tryParse(parts[2]);
    if (id == null || id > 9007199254740991) return null;
    return PublicEntityLink(parts[1], id);
  }
}
