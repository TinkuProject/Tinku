import 'package:flutter/material.dart';
import 'app_form_field_container.dart';

class AppTextField extends StatelessWidget {
  final String label;
  final TextEditingController controller;
  final String? Function(String?)? validator;
  final TextInputType? keyboardType;
  final int maxLines;
  final String? hint;
  final int? maxLength;

  const AppTextField({
    super.key,
    required this.label,
    required this.controller,
    this.validator,
    this.keyboardType,
    this.maxLines = 1,
    this.hint,
    this.maxLength,
  });

  @override
  Widget build(BuildContext context) {
    return AppFormFieldContainer(
      label: label,
      child: TextFormField(
        controller: controller,
        validator: validator,
        keyboardType: keyboardType,
        maxLines: maxLines,
        maxLength: maxLength,
        decoration: InputDecoration(
          counterText: maxLength == null ? null : '',
          hintText: hint,
          border: InputBorder.none,
          isDense: true,
        ),
      ),
    );
  }
}
