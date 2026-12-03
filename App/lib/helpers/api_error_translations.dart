String? translateDomainError(String message) {
  const messages = <String, String>{
    'the recorded condition photo cannot be replaced':
        'Este pedido ya tiene una foto registrada. Actualiza los pedidos para verla; no puede reemplazarse.',
    'condition evidence must be an image':
        'La constancia debe ser una imagen válida.',
    'only one condition photo is allowed':
        'Puedes adjuntar una sola foto como constancia.',
    'condition photo is too large':
        'La foto supera el límite permitido. Selecciona una imagen más pequeña.',
    'payment conditions changed. refresh the offer and reconcile any transfer before retrying.':
        'La oferta cambió. Revisa las condiciones actuales. Si ya transferiste, consulta tu historial y contacta a soporte antes de repetir el pago.',
    'payment conditions do not match the commercial offer':
        'El monto no coincide con la oferta actual. Si ya transferiste, contacta a soporte antes de repetir el pago.',
    'commercial offer not found or inactive':
        'Esta oferta ya no está disponible. Revisa tu historial si ya realizaste un pago.',
    'payment is still initializing. retry the same purchase.':
        'El pago todavía se está iniciando. Espera y reintenta esta misma compra.',
    'business already exists at this address':
        'Ya existe un negocio con ese nombre y dirección. Revisa tus negocios antes de continuar.',
    'event already exists at this address and time':
        'Ya creaste un evento con ese nombre, lugar y horario. Revisa tus eventos.',
    'event already exists for this creator and start time':
        'Ya creaste un evento con ese nombre y horario. Revisa tus eventos.',
    'creation key reused with different data':
        'Los datos del formulario cambiaron durante el envío. Revisa el formulario e intenta nuevamente.',
    'user already reviewed this entity':
        'Ya dejaste una reseña. Puedes editarla desde el detalle.',
    'unsupported file type':
        'El formato del archivo no está admitido. Usa JPG, PNG, WebP o PDF.',
    'cannot detect file type':
        'No se pudo leer el archivo. Selecciona una imagen o un PDF válido.',
    'image dimensions too large':
        'La imagen es demasiado grande. Reduce sus dimensiones e intenta nuevamente.',
    'too many files': 'Puedes adjuntar hasta 6 archivos por envío.',
    'email changes require verification':
        'Verifica el nuevo correo antes de guardar el cambio.',
    'stripe payment target mismatch':
        'Los datos del pago no coinciden. Contacta a soporte.',
    'gateway payments must be processed by stripe':
        'Este pago debe completarse con tarjeta.',
    'marketplace order is not ready for pickup':
        'El pedido todavía no está listo para retirar.',
    'marketplace pickup expired':
        'El plazo de retiro venció. Se procesará la devolución de tus Tinkus.',
    'idempotency key reused with different data':
        'La compra pendiente tiene otros datos. Revisa tus compras antes de continuar.',
    'warehouse must accept a stock request first':
        'El almacén debe aceptar primero tu solicitud de productos.',
    'business must be approved before configuring fulfillment':
        'El negocio debe estar aprobado para configurar sus retiros.',
    'receive a stock request before adjusting inventory':
        'Primero debes recibir los productos de una solicitud aprobada.',
    'reserved stock cannot be changed manually':
        'El stock reservado se actualiza automáticamente con los pedidos.',
    'event is not available for reservations':
        'Este evento no está disponible para reservas.',
    'invalid reservation transition':
        'No se puede realizar ese cambio en la reserva.',
    'used or finished reservations cannot be cancelled':
        'No se puede cancelar una reserva utilizada o de un evento finalizado.',
    'reservation refund requires review':
        'Esta reserva necesita una revisión para devolver los Tinkus. Contacta a soporte.',
    'organizer balance is insufficient for refund':
        'La devolución necesita revisión porque el organizador no tiene saldo disponible. Contacta a soporte.',
    'boost target and start date cannot be changed':
        'El negocio y la fecha de inicio del impulso no se pueden cambiar.',
  };
  final normalized = message.toLowerCase();
  for (final entry in messages.entries) {
    if (normalized.contains(entry.key)) return entry.value;
  }
  return null;
}
