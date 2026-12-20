import 'dart:convert';
import 'package:http/http.dart' as http;
import '../../models/payment_model.dart';
import 'base_service.dart';
import 'auth_service.dart';
import 'package:image_picker/image_picker.dart';
import 'creation_request.dart';
import '../core/enums.dart';

class PaymentService extends BaseService<PaymentModel> {
  PaymentService(AuthService authService, {http.Client? client})
    : super("payments", authService, client: client);

  @override
  PaymentModel fromJson(Map<String, dynamic> json) {
    return PaymentModel.fromJson(json);
  }

  Future<PaymentModel?> recoverAttempt(String key) async {
    final response = await request(
      () async => client.get(
        Uri.parse('$baseUrl/$endpoint/attempt/$key'),
        headers: await headers(),
      ),
    );
    if (response.statusCode == 204) return null;
    return fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }

  @override
  Map<String, dynamic> toJson(PaymentModel model) {
    return model.toJson();
  }

  Future<CommercialTerms> quote(PaymentType type, {int? targetId}) async {
    final uri = Uri.parse('$baseUrl/$endpoint/quote').replace(
      queryParameters: {
        'type': type.name,
        if (targetId != null) 'targetId': '$targetId',
      },
    );
    final response = await request(
      () async => client.get(uri, headers: await headers()),
    );
    return CommercialTerms.fromJson(
      jsonDecode(response.body) as Map<String, dynamic>,
    );
  }

  Future<PaymentModel> createPayment(CreatePaymentModel model) async {
    final response = await request(
      () async => client.post(
        Uri.parse('$baseUrl/$endpoint'),
        headers: await headers(),
        body: jsonEncode(model.toJson()),
      ),
    );

    return fromJson(jsonDecode(response.body));
  }

  Future<PaymentModel> createPaymentWithProof(
    CreatePaymentModel model, {
    required XFile proof,
    required CreationRequest creation,
    int? targetId,
    String? checkoutUserId,
  }) {
    final data = model.toJson();
    return createDataWithFiles(
      {
        ...data,
        if (checkoutUserId != null) 'checkout_user_id': checkoutUserId,
        'payment_request': {
          'type': data['type'],
          if (targetId != null) 'targetId': targetId,
        },
      },
      files: [proof],
      creation: creation,
    );
  }

  // =========================
  // GET MINE
  // =========================
  Future<List<PaymentModel>> getMine() async {
    final response = await request(
      () async => client.get(
        Uri.parse('$baseUrl/$endpoint/me'),
        headers: await headers(),
      ),
    );

    final data = jsonDecode(response.body);

    if (data is! List) {
      throw ApiException(response.statusCode, 'Formato inválido');
    }

    return data
        .map<PaymentModel>((e) => fromJson(Map<String, dynamic>.from(e)))
        .toList();
  }

  // =========================
  // SOFT DELETE
  // =========================
  Future<PaymentModel> softDelete(int id) async {
    final response = await request(
      () async => client.patch(
        Uri.parse('$baseUrl/$endpoint/$id'),
        headers: await headers(),
      ),
    );
    return fromJson(jsonDecode(response.body));
  }
}
