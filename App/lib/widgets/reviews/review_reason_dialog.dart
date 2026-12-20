import 'package:flutter/material.dart';

Future<String?> askReviewReason(BuildContext context, String title) {
  var reason = '';
  return showDialog<String>(
    context: context,
    builder: (dialogContext) => StatefulBuilder(
      builder: (context, setState) => AlertDialog(
        title: Text(title),
        content: TextField(
          autofocus: true,
          maxLength: 500,
          minLines: 3,
          maxLines: 5,
          decoration: const InputDecoration(
            labelText: 'Motivo',
            helperText: 'Al menos 10 caracteres',
          ),
          onChanged: (value) => setState(() => reason = value.trim()),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('Cancelar'),
          ),
          FilledButton(
            onPressed: reason.length < 10
                ? null
                : () => Navigator.pop(dialogContext, reason),
            child: const Text('Confirmar'),
          ),
        ],
      ),
    ),
  );
}
