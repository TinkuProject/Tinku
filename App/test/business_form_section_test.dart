import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tinkuapp/controllers/business/business_form_controller.dart';
import 'package:tinkuapp/models/business_contract.dart';
import 'package:tinkuapp/widgets/business/form/business_text_fields_section.dart';
import 'package:tinkuapp/widgets/common/form/app_text_field.dart';

class _FormController extends ChangeNotifier implements BusinessFormController {
  @override
  final nameCtrl = TextEditingController();
  @override
  final nitCtrl = TextEditingController();
  @override
  final phoneCtrl = TextEditingController();
  @override
  final emailCtrl = TextEditingController();
  @override
  final websiteCtrl = TextEditingController();
  @override
  final descCtrl = TextEditingController();

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);

  @override
  void dispose() {
    for (final controller in [
      nameCtrl,
      nitCtrl,
      phoneCtrl,
      emailCtrl,
      websiteCtrl,
      descCtrl,
    ]) {
      controller.dispose();
    }
    super.dispose();
  }
}

void main() {
  testWidgets(
    'business fields retain their labels, order and layout on a narrow screen',
    (tester) async {
      final controller = _FormController();
      addTearDown(controller.dispose);
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(320, 900);
      addTearDown(tester.view.resetDevicePixelRatio);
      addTearDown(tester.view.resetPhysicalSize);
      await tester.pumpWidget(
        MaterialApp(
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: const TextScaler.linear(2)),
            child: child!,
          ),
          home: Scaffold(
            body: SingleChildScrollView(
              padding: const EdgeInsets.all(12),
              child: BusinessTextFieldsSection(c: controller),
            ),
          ),
        ),
      );
      expect(tester.takeException(), isNull);
      final fields = tester
          .widgetList<AppTextField>(find.byType(AppTextField))
          .toList();
      final keys = ['name', 'nit', 'phone', 'email', 'website', 'description'];
      expect(
        fields.map((field) => field.label),
        keys.map((key) => businessFields[key]!.label),
      );
      expect(fields.map((field) => field.controller), [
        controller.nameCtrl,
        controller.nitCtrl,
        controller.phoneCtrl,
        controller.emailCtrl,
        controller.websiteCtrl,
        controller.descCtrl,
      ]);
      expect(fields.last.maxLines, 3);
      for (final field in tester.widgetList<TextField>(
        find.byType(TextField),
      )) {
        expect(field.decoration?.counterText, '');
      }
    },
  );

  testWidgets('shared business validators run in the existing form controls', (
    tester,
  ) async {
    final controller = _FormController();
    addTearDown(controller.dispose);
    final formKey = GlobalKey<FormState>();
    controller.nameCtrl.text = 'A';
    controller.descCtrl.text = 'Description';
    controller.emailCtrl.text = 'invalid@';
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: Form(
              key: formKey,
              child: BusinessTextFieldsSection(c: controller),
            ),
          ),
        ),
      ),
    );
    expect(formKey.currentState!.validate(), isFalse);
    controller.nameCtrl.text = 'Example';
    controller.emailCtrl.text = 'test@example.com';
    controller.websiteCtrl.text = 'example.com';
    expect(formKey.currentState!.validate(), isTrue);
    controller.websiteCtrl.text = 'invalid host';
    expect(formKey.currentState!.validate(), isFalse);
    await tester.pump();
    expect(tester.takeException(), isNull);
  });
}
