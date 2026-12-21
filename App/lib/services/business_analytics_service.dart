import 'dart:convert';
import '../config/config.dart';
import '../models/business_analytics_model.dart';
import 'auth_service.dart';

class BusinessAnalyticsService {
  final AuthService auth;
  BusinessAnalyticsService(this.auth);

  Future<BusinessAnalyticsModel> get(int businessId, int days) async {
    final token = await auth.getValidAccessToken();
    if (token == null) throw ApiException(401, 'Unauthorized');
    final response = await auth.client.get(
      Uri.parse(
        '${Config.baseUrl}/businesses/$businessId/analytics?days=$days',
      ),
      headers: {'Authorization': 'Bearer $token'},
    );
    if (response.statusCode != 200) {
      throw ApiException(response.statusCode, response.body);
    }
    return BusinessAnalyticsModel.fromJson(jsonDecode(response.body));
  }
}
