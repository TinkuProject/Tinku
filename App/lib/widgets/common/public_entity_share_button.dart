import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:share_plus/share_plus.dart';
import '../../models/public_entity_link.dart';
import 'loaders/app_loader.dart';

class PublicEntityShareButton extends StatelessWidget {
  final PublicEntityLink link;
  final String title;
  const PublicEntityShareButton({
    super.key,
    required this.link,
    required this.title,
  });

  @override
  Widget build(BuildContext context) => IconButton(
    tooltip: 'Compartir enlace o QR',
    color: Theme.of(context).colorScheme.primary,
    icon: const Icon(Icons.share_outlined),
    onPressed: () => showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _ShareSheet(link: link, title: title),
    ),
  );
}

class _ShareSheet extends StatefulWidget {
  final PublicEntityLink link;
  final String title;
  const _ShareSheet({required this.link, required this.title});
  @override
  State<_ShareSheet> createState() => _ShareSheetState();
}

class _ShareSheetState extends State<_ShareSheet> {
  bool _busy = false;
  String? _feedback;

  Future<void> _share(BuildContext anchor, {bool image = false}) async {
    if (_busy) return;
    final box = anchor.findRenderObject() as RenderBox?;
    final origin = box == null
        ? null
        : box.localToGlobal(Offset.zero) & box.size;
    setState(() {
      _busy = true;
      _feedback = null;
    });
    try {
      List<XFile>? files;
      if (image) {
        final recorder = ui.PictureRecorder();
        final canvas = Canvas(recorder);
        canvas.drawColor(Colors.white, BlendMode.src);
        canvas.translate(40, 40);
        final painter = QrPainter(
          data: widget.link.uri.toString(),
          version: QrVersions.auto,
          errorCorrectionLevel: QrErrorCorrectLevel.M,
          gapless: false,
        );
        painter.paint(canvas, const Size(688, 688));
        final picture = recorder.endRecording();
        final rendered = await picture.toImage(768, 768);
        final bytes = await rendered.toByteData(format: ui.ImageByteFormat.png);
        rendered.dispose();
        picture.dispose();
        if (bytes == null) throw StateError('QR unavailable');
        files = [
          XFile.fromData(bytes.buffer.asUint8List(), mimeType: 'image/png'),
        ];
      }
      if (!mounted) return;
      await SharePlus.instance.share(
        ShareParams(
          title: widget.title,
          subject: widget.title,
          text: '${widget.title}\n${widget.link.uri}',
          files: files,
          fileNameOverrides: image
              ? ['tinku-${widget.link.type}-${widget.link.id}.png']
              : null,
          sharePositionOrigin: origin,
        ),
      );
    } catch (_) {
      if (mounted) {
        setState(
          () => _feedback = 'No se pudo compartir. Podés copiar el enlace.',
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => SafeArea(
    child: SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(24, 8, 24, 24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            widget.title,
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.titleLarge,
          ),
          const SizedBox(height: 12),
          const Text(
            'Escaneá para ver la ficha pública en Tinku.',
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 12),
          Container(
            color: Colors.white,
            child: QrImageView(
              data: widget.link.uri.toString(),
              version: QrVersions.auto,
              size:
                  MediaQuery.sizeOf(context).width.clamp(0, 280).toDouble() -
                  48,
              padding: const EdgeInsets.all(20),
              backgroundColor: Colors.white,
              semanticsLabel: 'QR para abrir ${widget.title}',
            ),
          ),
          SelectableText(
            widget.link.uri.toString(),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 16),
          Wrap(
            alignment: WrapAlignment.center,
            spacing: 8,
            runSpacing: 8,
            children: [
              Builder(
                builder: (anchor) => FilledButton.icon(
                  onPressed: _busy ? null : () => _share(anchor),
                  icon: _busy
                      ? const AppLoader(
                          fullscreen: false,
                          compact: true,
                          color: Colors.white,
                        )
                      : const Icon(Icons.share_outlined),
                  label: const Text('Compartir enlace'),
                ),
              ),
              Builder(
                builder: (anchor) => OutlinedButton.icon(
                  onPressed: _busy ? null : () => _share(anchor, image: true),
                  icon: const Icon(Icons.qr_code),
                  label: const Text('Compartir QR'),
                ),
              ),
              TextButton.icon(
                onPressed: _busy
                    ? null
                    : () async {
                        await Clipboard.setData(
                          ClipboardData(text: widget.link.uri.toString()),
                        );
                        if (mounted) {
                          setState(() => _feedback = 'Enlace copiado.');
                        }
                      },
                icon: const Icon(Icons.copy),
                label: const Text('Copiar enlace'),
              ),
            ],
          ),
          if (_feedback != null)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Text(_feedback!, textAlign: TextAlign.center),
            ),
        ],
      ),
    ),
  );
}
