import 'package:flutter/material.dart';
import '../../../controllers/business/business_form_controller.dart';
import '../../common/form/app_text_field.dart';
import '../../../models/business_contract.dart';

class BusinessTextFieldsSection extends StatelessWidget {
  final BusinessFormController c;

  const BusinessTextFieldsSection({super.key, required this.c});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        AppTextField(
          label: businessFields['name']!.label,
          controller: c.nameCtrl,
          maxLength: businessFields['name']!.maxLength,
          validator: businessFields['name']!.validate,
        ),
        const SizedBox(height: 12),
        AppTextField(
          label: businessFields['nit']!.label,
          controller: c.nitCtrl,
          maxLength: businessFields['nit']!.maxLength,
          validator: businessFields['nit']!.validate,
        ),
        const SizedBox(height: 12),
        AppTextField(
          label: businessFields['phone']!.label,
          controller: c.phoneCtrl,
          maxLength: businessFields['phone']!.maxLength,
          validator: businessFields['phone']!.validate,
          keyboardType: TextInputType.phone,
        ),
        const SizedBox(height: 12),
        AppTextField(
          label: businessFields['email']!.label,
          controller: c.emailCtrl,
          maxLength: businessFields['email']!.maxLength,
          validator: businessFields['email']!.validate,
          keyboardType: TextInputType.emailAddress,
        ),
        const SizedBox(height: 12),
        AppTextField(
          label: businessFields['website']!.label,
          controller: c.websiteCtrl,
          maxLength: businessFields['website']!.maxLength,
          validator: businessFields['website']!.validate,
          keyboardType: TextInputType.url,
        ),
        const SizedBox(height: 12),
        AppTextField(
          label: businessFields['description']!.label,
          controller: c.descCtrl,
          maxLength: businessFields['description']!.maxLength,
          validator: businessFields['description']!.validate,
          maxLines: 3,
        ),
      ],
    );
  }
}
