import 'package:tinkuapp/widgets/common/loaders/app_loader.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:intl/intl.dart';

import '../../helpers/error_message_helper.dart';
import '../../models/marketplace_model.dart';
import '../../models/media_policy.dart';
import '../../ui/themes/colors.dart';
import '../shared/media/media_picker_section.dart';

class OrderConditionPhoto extends StatelessWidget {
  const OrderConditionPhoto({
    super.key,
    required this.order,
    this.compact = false,
  });
  final MarketplaceOrderModel order;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final url = order.conditionPhotoUrl;
    if (url == null || url.isEmpty) return const SizedBox.shrink();
    final date = order.conditionPhotoUploadedAt;
    Widget image() => Image.network(
      url,
      fit: BoxFit.contain,
      height: 220,
      width: double.infinity,
      errorBuilder: (_, __, ___) => const SizedBox(
        height: 100,
        child: Center(
          child: Text(
            'No se pudo cargar la foto. Actualiza los pedidos para reintentar.',
          ),
        ),
      ),
    );
    final content = Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Estado del producto antes del retiro',
            style: TextStyle(fontWeight: FontWeight.w700),
          ),
          if (date != null)
            Text(
              'Registrado el ${DateFormat('dd/MM/yyyy HH:mm').format(date.toLocal())}',
              style: const TextStyle(
                color: AppColors.textSecondary,
                fontSize: 12,
              ),
            ),
          const SizedBox(height: 8),
          InkWell(
            onTap: () => showDialog<void>(
              context: context,
              builder: (context) => Dialog(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    InteractiveViewer(child: image()),
                    TextButton(
                      onPressed: () => Navigator.pop(context),
                      child: const Text('Cerrar'),
                    ),
                  ],
                ),
              ),
            ),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: image(),
            ),
          ),
        ],
      ),
    );
    if (!compact) return content;
    return ExpansionTile(
      tilePadding: EdgeInsets.zero,
      leading: ClipRRect(
        borderRadius: BorderRadius.circular(8),
        child: Image.network(
          url,
          width: 48,
          height: 48,
          fit: BoxFit.cover,
          errorBuilder: (_, __, ___) => const Icon(Icons.photo_outlined),
        ),
      ),
      title: const Text('Constancia del producto'),
      subtitle: const Text('Toca para ver la imagen y su fecha'),
      children: [content],
    );
  }
}

/// Keeps the selected file visible when an upload fails so the user can retry.
class OrderReadySheet extends StatefulWidget {
  const OrderReadySheet({
    super.key,
    required this.onConfirm,
    this.alreadyReady = false,
  });
  final Future<void> Function(XFile? photo) onConfirm;
  final bool alreadyReady;

  @override
  State<OrderReadySheet> createState() => _OrderReadySheetState();
}

class _OrderReadySheetState extends State<OrderReadySheet> {
  XFile? photo;
  bool saving = false;
  bool picking = false;
  String? error;

  Future<void> pick() async {
    if (saving || picking) return;
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(Icons.camera_alt_outlined),
              title: const Text('Tomar foto'),
              onTap: () => Navigator.pop(context, ImageSource.camera),
            ),
            ListTile(
              leading: const Icon(Icons.photo_library_outlined),
              title: const Text('Elegir de la galería'),
              onTap: () => Navigator.pop(context, ImageSource.gallery),
            ),
          ],
        ),
      ),
    );
    if (source == null || !mounted) return;
    setState(() => picking = true);
    try {
      final selected = await ImagePicker().pickImage(source: source);
      if (mounted && selected != null) {
        setState(() {
          photo = selected;
          error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => error = userFacingError(e));
    } finally {
      if (mounted) setState(() => picking = false);
    }
  }

  Future<void> confirm() async {
    if (saving || picking) return;
    setState(() {
      saving = true;
      error = null;
    });
    try {
      await widget.onConfirm(photo);
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => error = userFacingError(e));
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !saving && !picking,
    child: SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(
          20,
          12,
          20,
          20 + MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              widget.alreadyReady
                  ? 'Registrar estado del producto'
                  : 'Listo para retirar',
              style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),
            const Text(
              'Puedes adjuntar una foto opcional antes de la entrega. El comprador podrá verla. Una vez guardada, no podrá reemplazarse.',
            ),
            const SizedBox(height: 16),
            AbsorbPointer(
              absorbing: saving || picking,
              child: MediaPickerSection(
                images: [if (photo != null) photo!],
                maxImages: UploadPolicy.maxFilesFor(
                  'marketplace_order_evidence',
                ),
                onAdd: pick,
                onRemove: (_) => setState(() => photo = null),
              ),
            ),
            if (error != null)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Text(
                  error!,
                  style: const TextStyle(color: AppColors.error),
                ),
              ),
            FilledButton.icon(
              onPressed:
                  saving || picking || (widget.alreadyReady && photo == null)
                  ? null
                  : confirm,
              icon: saving
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: AppLoader(fullscreen: false, compact: true),
                    )
                  : const Icon(Icons.check),
              label: Text(
                saving
                    ? 'Guardando...'
                    : widget.alreadyReady
                    ? 'Guardar constancia'
                    : 'Confirmar pedido listo',
              ),
            ),
            TextButton(
              onPressed: saving || picking
                  ? null
                  : () => Navigator.pop(context, false),
              child: const Text('Volver'),
            ),
          ],
        ),
      ),
    ),
  );
}
