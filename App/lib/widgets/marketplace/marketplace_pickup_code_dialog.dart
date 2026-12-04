import 'package:flutter/material.dart';

class MarketplacePickupCodeDialog extends StatefulWidget {
  const MarketplacePickupCodeDialog({super.key});

  @override
  State<MarketplacePickupCodeDialog> createState() =>
      _MarketplacePickupCodeDialogState();
}

class _MarketplacePickupCodeDialogState
    extends State<MarketplacePickupCodeDialog> {
  final _controller = TextEditingController();
  final _focusNode = FocusNode();
  bool _closing = false;

  void _close([String? code]) {
    if (!mounted || _closing || ModalRoute.of(context)?.isCurrent != true) {
      return;
    }
    _closing = true;
    _focusNode.unfocus();
    Navigator.of(context).pop(code);
  }

  void _submit() {
    if (!mounted || _closing) return;
    final code = _controller.text.trim();
    if (code.isNotEmpty) _close(code);
  }

  @override
  void dispose() {
    _focusNode.dispose();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Clave de retiro'),
      scrollable: true,
      content: TextField(
        controller: _controller,
        focusNode: _focusNode,
        autofocus: true,
        autocorrect: false,
        enableSuggestions: false,
        textCapitalization: TextCapitalization.characters,
        textInputAction: TextInputAction.done,
        onChanged: (_) => setState(() {}),
        onSubmitted: (_) => _submit(),
        decoration: const InputDecoration(
          labelText: 'Clave',
          hintText: 'TK-XXXXXXXX',
        ),
      ),
      actions: [
        TextButton(onPressed: () => _close(), child: const Text('Cancelar')),
        FilledButton(
          onPressed: _controller.text.trim().isEmpty ? null : _submit,
          child: const Text('Validar'),
        ),
      ],
    );
  }
}
