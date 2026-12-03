import 'package:flutter/material.dart';
import '../../../controllers/business/business_form_controller.dart';
import '../../../models/business_contract.dart';
import '../../common/form/app_dropdown_field.dart';

class BusinessCategorySection extends StatelessWidget {
  final BusinessFormController c;

  const BusinessCategorySection({super.key, required this.c});

  @override
  Widget build(BuildContext context) {
    return AppDropdownField<int>(
      label: businessFields['category_id']!.label,
      value: c.selectedCategoryId,
      items: c.categories.entries
          .map((e) => DropdownMenuItem(value: e.key, child: Text(e.value)))
          .toList(),
      validator: businessFields['category_id']!.validate,
      onChanged: c.setCategory,
    );
  }
}
