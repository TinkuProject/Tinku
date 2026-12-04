-- Local-only fixtures. Execute exclusively through scripts/seedLocalData.ts.
-- Objects in pg_temp disappear with this connection; no schema or policy changes.
CREATE FUNCTION pg_temp.demo_row(p_table regclass, p_key jsonb, p_data jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_row jsonb; v_columns text; v_values text;
BEGIN
  EXECUTE format('SELECT to_jsonb(t) FROM %s t WHERE to_jsonb(t) @> $1 LIMIT 1', p_table)
    INTO v_row USING p_key;
  IF v_row IS NOT NULL THEN RETURN v_row; END IF;
  SELECT string_agg(format('%I', key), ', '),
    string_agg(format('(jsonb_populate_record(NULL::%s, $1)).%I', p_table, key), ', ')
    INTO v_columns, v_values FROM jsonb_object_keys(p_key || p_data) AS key;
  EXECUTE format('INSERT INTO %s AS t (%s) SELECT %s RETURNING to_jsonb(t)',
    p_table, v_columns, v_values) INTO v_row USING p_key || p_data;
  RETURN v_row;
END;
$$;

CREATE FUNCTION pg_temp.demo_media(p_type media_entity_type, p_id text, p_label text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM media WHERE entity_type=p_type AND entity_id=p_id AND is_primary) THEN RETURN; END IF;
  PERFORM pg_temp.demo_row('media', jsonb_build_object('entity_type',p_type,'entity_id',p_id,
    'description','Demo local: portada'), jsonb_build_object('type','image','is_primary',true,
      'url','https://placehold.co/960x640/316cb9/FFFFFF/png?text=Tinku+Demo+' || replace(p_label,' ','+')));
END;
$$;

DO $$
DECLARE
  v_partner uuid := (SELECT id FROM users WHERE email='partner@test.com');
  v_admin uuid := (SELECT id FROM users WHERE email='admin@test.com');
  v_buyer uuid := (SELECT id FROM users WHERE email='user@test.com');
  v_applicant uuid := (SELECT id FROM users WHERE email='applicant@tinku.local');
  v_user record; v_item record; v_row jsonb; v_category bigint; v_id bigint;
  v_cafe bigint; v_crafts bigint; v_supply bigint; v_unowned bigint;
  v_warehouse bigint; v_location bigint; v_event bigint; v_payment bigint; v_plan bigint;
  v_line bigint; v_direction route_direction; v_points geometry;
  v_ref text; v_quote jsonb; v_state text;
BEGIN
  -- Baseline catalogues are already provided by db:init/migrations. Add missing
  -- categories without changing the configuration or catalogues of this database.
  FOR v_item IN SELECT * FROM (VALUES
    ('Gastronomia','business','business'),('Comercio','business','business'),
    ('Servicios profesionales','business','service'),('Cultura','event',NULL),
    ('Entretenimiento','event',NULL),('Capacitacion','event',NULL),
    ('Naturaleza','tourist_place',NULL),('Patrimonio','tourist_place',NULL),
    ('Artesania','product',NULL),('Alimentos','product',NULL)
  ) AS x(name,entity_type,business_type) LOOP
    PERFORM pg_temp.demo_row('categories', jsonb_build_object('name',v_item.name),
      jsonb_build_object('entity_type',v_item.entity_type,'business_type',v_item.business_type,'status','active'));
  END LOOP;

  v_row := pg_temp.demo_row('labels',jsonb_build_object('code','demo_partner'),
    jsonb_build_object('description','Etiqueta demo de socio; no agrega permisos ajenos al rol.'));
  v_id := (v_row->>'id')::bigint;
  INSERT INTO label_permissions(label_id,permission_id)
    SELECT v_id,id FROM permissions WHERE code='owned_content.manage' ON CONFLICT DO NOTHING;
  INSERT INTO user_labels(user_id,label_id) VALUES (v_partner,v_id) ON CONFLICT DO NOTHING;

  FOR v_user IN SELECT id,email,role FROM users WHERE id IN (v_partner,v_admin,v_buyer,v_applicant) LOOP
    INSERT INTO wallets(user_id,balance) VALUES (v_user.id,0) ON CONFLICT DO NOTHING;
    IF NOT EXISTS (SELECT 1 FROM financial_transactions WHERE user_id=v_user.id
        AND description='Demo local: saldo inicial v1') THEN
      PERFORM set_config('app.user_id',v_admin::text,true);
      PERFORM set_config('app.user_role','admin',true);
      PERFORM admin_adjustment(v_user.id,20000,'Demo local: saldo inicial v1');
      PERFORM write_audit_log(v_admin,'local_demo_funded','user',NULL,
        jsonb_build_object('account',v_user.email,'amount',20000));
    END IF;
  END LOOP;

  FOR v_item IN SELECT * FROM (VALUES
    ('[Demo] Cafe del Prado','Gastronomia','business','active',true,-17.3860,-66.1571,'Av. Ballivian, El Prado'),
    ('[Demo] Artesanias del Valle','Comercio','business','active',true,-17.3939,-66.1570,'Plaza 14 de Septiembre'),
    ('[Demo] Taller de bicicletas','Servicios profesionales','service','active',true,-17.3781,-66.1545,'Zona Recoleta'),
    ('[Demo] Tienda del administrador','Comercio','business','active',true,-17.3950,-66.1640,'Av. Heroinas oeste'),
    ('[Demo] Negocio para reclamar','Comercio','business','active',true,-17.3910,-66.1490,'Av. Oquendo'),
    ('[Demo] Negocio pendiente','Gastronomia','business','pending',false,-17.3890,-66.1600,'Centro, solicitud demo')
  ) AS x(name,category,btype,status,validated,lat,lng,address) LOOP
    SELECT id INTO v_category FROM categories WHERE name=v_item.category;
    v_row := pg_temp.demo_row('businesses',jsonb_build_object('name',v_item.name),
      jsonb_build_object('category_id',v_category,'business_type',v_item.btype,
        'owner_id',CASE WHEN v_item.name='[Demo] Negocio para reclamar' THEN NULL
          WHEN v_item.name='[Demo] Tienda del administrador' THEN v_admin ELSE v_partner END,
        'description','Contenido ficticio para probar Tinku en desarrollo local.',
        'address',v_item.address,'location',format('SRID=4326;POINT(%s %s)',v_item.lng,v_item.lat),
        'phone','70000001','email','demo@example.test','status',v_item.status,'validated',v_item.validated));
    v_id := (v_row->>'id')::bigint;
    PERFORM pg_temp.demo_media('business',v_id::text,'Negocio');
    PERFORM pg_temp.demo_row('social_links',jsonb_build_object('business_id',v_id,'platform','website'),
      jsonb_build_object('url','https://example.com'));
    IF v_item.status='active' AND v_item.name <> '[Demo] Negocio para reclamar' THEN
      PERFORM pg_temp.demo_row('business_fulfillment_options',jsonb_build_object('business_id',v_id),
        jsonb_build_object('pickup_in_store',true,'warehouse_delivery',true,'notes','Demo: ambos tipos de retiro habilitados.'));
    END IF;
    FOR v_state IN SELECT unnest(ARRAY['monday','tuesday','wednesday','thursday','friday','saturday']) LOOP
      PERFORM pg_temp.demo_row('opening_hours',jsonb_build_object('entity_type','business','entity_id',v_id,'week_day',v_state),
        jsonb_build_object('start_time','08:00','end_time','20:00'));
    END LOOP;
  END LOOP;
  SELECT id INTO v_cafe FROM businesses WHERE name='[Demo] Cafe del Prado';
  SELECT id INTO v_crafts FROM businesses WHERE name='[Demo] Artesanias del Valle';
  SELECT id INTO v_supply FROM businesses WHERE name='[Demo] Tienda del administrador';
  SELECT id INTO v_unowned FROM businesses WHERE name='[Demo] Negocio para reclamar';

  PERFORM pg_temp.demo_row('certifications',jsonb_build_object('business_id',v_cafe,'name','[Demo] Reconocimiento local'),
    jsonb_build_object('license_number','DEMO-2026-001','status','active'));
  PERFORM pg_temp.demo_row('business_claim_requests',jsonb_build_object('business_id',v_unowned,'user_id',v_partner),
    jsonb_build_object('comment','Demo local: revisar propiedad. Adjuntar documentación real desde el flujo del cliente.'));
  PERFORM pg_temp.demo_row('entity_updates',jsonb_build_object('entity_type','business','entity_id',v_cafe,
      'creator_id',v_partner,'data',jsonb_build_object('description','Descripcion actualizada desde la solicitud demo.')));

  FOR v_item IN SELECT * FROM (VALUES
    ('[Demo] Almacen Centro','active',true,-17.3950,-66.1570),
    ('[Demo] Almacen Norte','active',true,-17.3760,-66.1544),
    ('[Demo] Almacen pendiente','pending',false,-17.3900,-66.1700)
  ) AS x(name,status,validated,lat,lng) LOOP
    v_row := pg_temp.demo_row('warehouses',jsonb_build_object('name',v_item.name),
      jsonb_build_object('owner_id',v_partner,'description','Almacen ficticio para pruebas locales.',
        'address','Cochabamba, ubicacion demo','phone','70000002','email','almacen@example.test',
        'location',format('SRID=4326;POINT(%s %s)',v_item.lng,v_item.lat),
        'status',v_item.status,'validated',v_item.validated));
    v_id := (v_row->>'id')::bigint;
    PERFORM pg_temp.demo_media('warehouse',v_id::text,'Almacen');
    v_row := pg_temp.demo_row('warehouse_locations',jsonb_build_object('warehouse_id',v_id,'code','A'),
      jsonb_build_object('name','Zona A','sort_order',0,'created_by',v_partner));
    PERFORM pg_temp.demo_row('warehouse_locations',jsonb_build_object('warehouse_id',v_id,'code','A-01'),
      jsonb_build_object('name','Estante A-01','parent_id',(v_row->>'id')::bigint,'sort_order',1,'created_by',v_partner));
    IF v_item.status='active' THEN
      INSERT INTO business_warehouses(business_id,warehouse_id)
      SELECT id,v_id FROM businesses WHERE id IN (v_cafe,v_crafts,v_supply) ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;
  SELECT id INTO v_warehouse FROM warehouses WHERE name='[Demo] Almacen Centro';
  SELECT id INTO v_location FROM warehouse_locations WHERE warehouse_id=v_warehouse AND code='A-01';

  FOR v_item IN SELECT * FROM (VALUES
    ('[Demo] Cafe molido 250g',v_cafe,'Alimentos',35,70,'small','active'),
    ('[Demo] Caja de desayuno',v_cafe,'Alimentos',60,60,'medium','active'),
    ('[Demo] Taza artesanal',v_crafts,'Artesania',45,80,'small','active'),
    ('[Demo] Canasta del valle',v_crafts,'Artesania',90,55,'large','active'),
    ('[Demo] Agenda de papel',v_supply,'Artesania',25,80,'small','active'),
    ('[Demo] Producto agotado',v_crafts,'Artesania',15,0,'small','out_of_stock'),
    ('[Demo] Producto inactivo',v_crafts,'Artesania',20,15,'medium','inactive')
  ) AS x(name,business_id,category,price,stock,volume,status) LOOP
    SELECT id INTO v_category FROM categories WHERE name=v_item.category;
    v_row := pg_temp.demo_row('products',jsonb_build_object('name',v_item.name,'business_id',v_item.business_id),
      jsonb_build_object('category_id',v_category,'description','Producto demo; no representa una oferta real.',
        'price',v_item.price,'tinku_price',v_item.price,'stock',v_item.stock,'volume_tier',v_item.volume,'status',v_item.status));
    v_id := (v_row->>'id')::bigint;
    PERFORM pg_temp.demo_media('product',v_id::text,'Producto');
    IF v_item.status='active' THEN
      SELECT owner_id INTO v_user FROM businesses WHERE id=v_item.business_id;
      IF NOT EXISTS (SELECT 1 FROM product_publications WHERE product_id=v_id) THEN
        PERFORM set_config('app.user_id',v_user.owner_id::text,true);
        PERFORM set_config('app.user_role',CASE WHEN v_user.owner_id=v_admin THEN 'admin' ELSE 'partner' END,true);
        PERFORM create_product_publication_with_charge(v_user.owner_id,v_id,40,NULL,v_item.price,'tinkus');
      END IF;
      PERFORM pg_temp.demo_row('warehouse_inventory',jsonb_build_object('warehouse_id',v_warehouse,'product_id',v_id),
        jsonb_build_object('quantity',20,'location_id',v_location,'status','available'));
      PERFORM pg_temp.demo_row('warehouse_product_history',jsonb_build_object('warehouse_id',v_warehouse,
        'product_id',v_id,'reason','Demo local: inventario inicial'),
        jsonb_build_object('previous_quantity',0,'new_quantity',20,'changed_by',v_partner));
    END IF;
  END LOOP;

  FOR v_item IN SELECT * FROM (VALUES ('pending',2),('approved',3),('sent',4)) AS x(status,quantity) LOOP
    PERFORM pg_temp.demo_row('warehouse_stock_requests',jsonb_build_object('notes','Demo local: envio '||v_item.status),
      jsonb_build_object('business_id',v_cafe,'warehouse_id',v_warehouse,
        'product_id',(SELECT id FROM products WHERE name='[Demo] Cafe molido 250g'),
        'requested_by',v_partner,'quantity',v_item.quantity,'status',v_item.status,
        'processed_by',CASE WHEN v_item.status <> 'pending' THEN v_partner END,
        'processed_at',CASE WHEN v_item.status <> 'pending' THEN now() END,
        'sent_at',CASE WHEN v_item.status='sent' THEN now() END,'location_id',v_location));
  END LOOP;

  FOR v_item IN SELECT * FROM (VALUES
    ('[Demo] Feria de hoy','Cultura',-1,8,20,'active'),
    ('[Demo] Taller de artesania','Capacitacion',48,52,30,'active'),
    ('[Demo] Festival gratuito','Entretenimiento',168,176,0,'active'),
    ('[Demo] Encuentro de dos dias','Cultura',24,54,25,'active'),
    ('[Demo] Evento pendiente','Cultura',240,244,15,'pending'),
    ('[Demo] Evento cancelado','Cultura',264,268,0,'cancelled')
  ) AS x(name,category,start_hours,end_hours,price,status) LOOP
    SELECT id INTO v_category FROM categories WHERE name=v_item.category;
    v_row := pg_temp.demo_row('events',jsonb_build_object('name',v_item.name),
      jsonb_build_object('creator_id',v_partner,'business_id',v_cafe,'category_id',v_category,
        'description','Evento ficticio para reservas, calendario y validacion de entradas.',
        'start_date',now()+make_interval(hours=>v_item.start_hours),
        'end_date',now()+make_interval(hours=>v_item.end_hours),
        'capacity',60,'tinku_price',v_item.price,'address','El Prado, Cochabamba',
        'location','SRID=4326;POINT(-66.1571 -17.3860)','status',v_item.status));
    v_event := (v_row->>'id')::bigint;
    PERFORM pg_temp.demo_media('event',v_event::text,'Evento');
    IF v_item.status='active' THEN
      FOR v_user IN SELECT id,role FROM users WHERE id IN (v_buyer,v_admin) LOOP
        IF NOT EXISTS (SELECT 1 FROM reservations WHERE event_id=v_event AND user_id=v_user.id) THEN
          PERFORM set_config('app.user_id',v_user.id::text,true);
          PERFORM set_config('app.user_role',v_user.role::text,true);
          PERFORM create_reservation_with_payment(v_user.id,v_event,2);
        END IF;
      END LOOP;
    END IF;
  END LOOP;

  FOR v_item IN SELECT * FROM (VALUES
    ('[Demo] Plaza 14 de Septiembre','Patrimonio',-17.3939,-66.1570),
    ('[Demo] Paseo de la Recoleta','Patrimonio',-17.3764,-66.1544),
    ('[Demo] Parque del centro','Naturaleza',-17.3830,-66.1605)
  ) AS x(name,category,lat,lng) LOOP
    SELECT id INTO v_category FROM categories WHERE name=v_item.category;
    v_row := pg_temp.demo_row('tourist_places',jsonb_build_object('name',v_item.name),
      jsonb_build_object('category_id',v_category,'created_by',v_admin,'status','active',
        'description','Ficha demostrativa para mapas, favoritos, visitas y reseñas.',
        'address','Cochabamba, Bolivia','location',format('SRID=4326;POINT(%s %s)',v_item.lng,v_item.lat)));
    v_id := (v_row->>'id')::bigint;
    PERFORM pg_temp.demo_media('tourist_place',v_id::text,'Turismo');
    INSERT INTO tourist_place_tags(tourist_place_id,tag_id)
      SELECT v_id,id FROM tags WHERE name IN ('Familiar','Cultural','Accesible') ON CONFLICT DO NOTHING;
  END LOOP;

  PERFORM set_config('app.user_id',v_partner::text,true);
  PERFORM set_config('app.user_role','partner',true);
  IF NOT EXISTS (SELECT 1 FROM discounts WHERE business_id=v_cafe AND description='[Demo] Descuento de temporada') THEN
    PERFORM create_discount_with_charge(v_partner,v_cafe::int,'[Demo] Descuento de temporada',15,now(),now()+interval '30 days','active');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM boosts WHERE entity_type='business' AND entity_id=v_cafe) THEN
    PERFORM create_boost_with_charge(v_partner,'business',v_cafe::int,now(),now()+interval '7 days');
  END IF;

  -- No gateway calls or counterfeit proof URLs. Pending payments intentionally
  -- require a real attachment through the client before approval is possible.
  SELECT id INTO v_plan FROM subscription_plans WHERE status='active' ORDER BY id LIMIT 1;
  IF v_plan IS NOT NULL THEN
    PERFORM pg_temp.demo_row('user_subscriptions',jsonb_build_object('user_id',v_partner,'plan_id',v_plan),
      jsonb_build_object('start_date',now(),'end_date',now()+interval '1 month','status','active'));
  END IF;
  FOR v_item IN SELECT * FROM (VALUES
    (v_partner,'coin_purchase',(SELECT id FROM coin_packages WHERE name='Basico'),'coins'),
    (v_partner,'subscription',v_plan,'subscription'),
    (v_applicant,'partner_upgrade',NULL::bigint,'partner')
  ) AS x(user_id,type,target_id,code) LOOP
    v_ref := 'local-demo:'||v_item.code;
    IF EXISTS (SELECT 1 FROM payments WHERE external_reference=v_ref) THEN CONTINUE; END IF;
    IF EXISTS (SELECT 1 FROM payment_requests WHERE user_id=v_item.user_id AND type=v_item.type::payment_type AND status='pending') THEN CONTINUE; END IF;
    v_quote := finance_quote(v_item.type::payment_type,v_item.target_id);
    INSERT INTO payments(user_id,method,amount,amount_minor,currency_minor_unit,currency,
      type,external_reference,description,commercial_snapshot)
    VALUES(v_item.user_id,'qr',(v_quote->>'amount_minor')::numeric/100,
      (v_quote->>'amount_minor')::bigint,2,'BOB',v_item.type::payment_type,v_ref,
      'Demo local: requiere comprobante; no representa un pago real.',v_quote) RETURNING id INTO v_payment;
    INSERT INTO payment_requests(user_id,payment_id,type,target_id,comment)
      VALUES(v_item.user_id,v_payment,v_item.type::payment_type,v_item.target_id,'Demo: pendiente de adjuntar comprobante.');
  END LOOP;
  PERFORM set_config('app.user_id',v_partner::text,true);
  PERFORM set_config('app.user_role','partner',true);
  IF NOT EXISTS (SELECT 1 FROM cashout_requests WHERE user_id=v_partner AND comment='Demo local: retiro pendiente')
      AND NOT EXISTS (SELECT 1 FROM cashout_requests WHERE user_id=v_partner AND status='pending') THEN
    SELECT id INTO v_id FROM cashout_packages WHERE status='active' ORDER BY tinkus_amount LIMIT 1;
    IF v_id IS NOT NULL THEN PERFORM create_cashout_request(v_partner,v_id,'Demo local: retiro pendiente'); END IF;
  END IF;

  FOR v_item IN SELECT 'business' AS type,id FROM businesses WHERE id IN (v_cafe,v_crafts)
    UNION ALL SELECT 'tourist_place',id FROM tourist_places WHERE name LIKE '[Demo]%' LOOP
    FOR v_user IN SELECT id FROM users WHERE id IN (v_buyer,v_partner) LOOP
      PERFORM pg_temp.demo_row('user_visits',jsonb_build_object('user_id',v_user.id,'entity_type',v_item.type,
        'entity_id',v_item.id,'type','favorited'));
      PERFORM pg_temp.demo_row('user_visits',jsonb_build_object('user_id',v_user.id,'entity_type',v_item.type,
        'entity_id',v_item.id,'type','visited'));
    END LOOP;
    PERFORM pg_temp.demo_row('reviews',jsonb_build_object('user_id',v_buyer,'entity_type',v_item.type,'entity_id',v_item.id),
      jsonb_build_object('rating',5,'comment','[Demo] Buena experiencia para probar las reseñas.',
        'owner_reply',CASE WHEN v_item.type='business' THEN 'Gracias por visitar nuestro negocio demo.' END,
        'owner_reply_user_id',CASE WHEN v_item.type='business' THEN v_partner END,
        'owner_reply_at',CASE WHEN v_item.type='business' THEN now() END));
  END LOOP;
  FOR v_id IN SELECT id FROM businesses WHERE id IN (v_cafe,v_crafts,v_supply) LOOP
    INSERT INTO business_view_daily(business_id,day,views_count)
      SELECT v_id,current_date-n,5+n*2 FROM generate_series(0,13) AS n ON CONFLICT DO NOTHING;
    INSERT INTO business_view_totals(business_id,total_views,last_viewed_at)
      SELECT v_id,sum(views_count),now() FROM business_view_daily WHERE business_id=v_id ON CONFLICT DO NOTHING;
  END LOOP;
  PERFORM pg_temp.demo_row('reviews',jsonb_build_object('user_id',v_applicant,'entity_type','business','entity_id',v_crafts),
    jsonb_build_object('rating',2,'comment','[Demo] Reseña reportada para practicar moderacion.','status','reported'));

  FOR v_item IN SELECT * FROM (VALUES
    ('[Demo] Recarga Centro',-17.3935,-66.1570),('[Demo] Recarga Norte',-17.3780,-66.1545)
  ) AS x(name,lat,lng) LOOP
    v_row := pg_temp.demo_row('charging_points',jsonb_build_object('name',v_item.name),
      jsonb_build_object('address','Cochabamba, punto demo','status','active',
        'location',format('SRID=4326;POINT(%s %s)',v_item.lng,v_item.lat)));
    v_id := (v_row->>'id')::bigint;
    PERFORM pg_temp.demo_media('charging_point',v_id::text,'Recarga');
    PERFORM pg_temp.demo_row('charging_point_warehouses',jsonb_build_object('charging_point_id',v_id,'warehouse_id',v_warehouse));
  END LOOP;

  -- Synthetic street-shaped examples, not verified official public routes.
  FOR v_item IN SELECT * FROM (VALUES
    ('[Demo] Centro - Recoleta','Micro','LINESTRING(-66.1570 -17.4040,-66.1570 -17.3980,-66.1570 -17.3939,-66.1570 -17.3890,-66.1571 -17.3860,-66.1545 -17.3860,-66.1545 -17.3810,-66.1544 -17.3764,-66.1544 -17.3715)'),
    ('[Demo] Eje Heroinas','Bus','LINESTRING(-66.1800 -17.3950,-66.1740 -17.3950,-66.1680 -17.3950,-66.1640 -17.3950,-66.1570 -17.3950,-66.1510 -17.3950,-66.1450 -17.3950,-66.1390 -17.3950)'),
    ('[Demo] Prado - Parque','Trufi','LINESTRING(-66.1570 -17.3970,-66.1570 -17.3939,-66.1570 -17.3890,-66.1571 -17.3860,-66.1605 -17.3860,-66.1605 -17.3830,-66.1605 -17.3790)')
  ) AS x(name,vehicle,wkt) LOOP
    v_row := pg_temp.demo_row('vehicle_types',jsonb_build_object('name',v_item.vehicle));
    v_row := pg_temp.demo_row('transport_lines',jsonb_build_object('name',v_item.name),
      jsonb_build_object('vehicle_type_id',(v_row->>'id')::bigint,'status','active'));
    v_line := (v_row->>'id')::bigint;
    IF NOT EXISTS (SELECT 1 FROM transport_routes WHERE transport_line_id=v_line) THEN
      FOREACH v_direction IN ARRAY ARRAY['outbound','return']::route_direction[] LOOP
        v_points := ST_GeomFromText(v_item.wkt,4326);
        IF v_direction='return' THEN
          v_points := ST_Translate(ST_Reverse(v_points),0.0003,0);
        END IF;
        INSERT INTO transport_routes(transport_line_id,direction,stop_order,location)
          SELECT v_line,v_direction,(point.path[1]-1),point.geom::geography
          FROM ST_DumpPoints(ST_Segmentize(v_points::geography,80)::geometry) AS point;
      END LOOP;
    END IF;
    PERFORM pg_temp.demo_media('transport_line',v_line::text,'Transporte');
  END LOOP;
  -- Refresh only demo entities; preserve manual associations for other content.
  FOR v_item IN SELECT 'business' AS type,id,location FROM businesses WHERE name LIKE '[Demo]%'
    UNION ALL SELECT 'event',id,location FROM events WHERE name LIKE '[Demo]%'
    UNION ALL SELECT 'tourist_place',id,location FROM tourist_places WHERE name LIKE '[Demo]%' LOOP
    PERFORM refresh_entity_transport_relations(v_item.type::visit_entity,v_item.id,
      ST_Y(v_item.location::geometry),ST_X(v_item.location::geometry),1000);
  END LOOP;

  FOR v_user IN SELECT id FROM users WHERE id IN (v_partner,v_admin,v_buyer) LOOP
    PERFORM pg_temp.demo_row('notifications',jsonb_build_object('user_id',v_user.id,'title','[Demo] Datos locales listos'),
      jsonb_build_object('message','Explora los negocios, eventos, pedidos y rutas de prueba.','route','/home','type','system','read',false));
  END LOOP;
END;
$$;

-- Marketplace fixtures preserve the economic ledger and stock reservations.
DO $$
DECLARE
  v_buyer uuid := (SELECT id FROM users WHERE email='user@test.com');
  v_partner uuid := (SELECT id FROM users WHERE email='partner@test.com');
  v_warehouse bigint := (SELECT id FROM warehouses WHERE name='[Demo] Almacen Centro');
  v_case record; v_pub record; v_order bigint; v_tx bigint; v_delivery bigint;
  v_price int; v_reward int; v_total int; v_qty int := 1;
  v_customer uuid; v_key uuid; v_stock int;
BEGIN
  FOR v_case IN SELECT * FROM (VALUES
    ('store-paid','[Demo] Cafe molido 250g','pickup','paid',false),
    ('store-preparing','[Demo] Taza artesanal','pickup','preparing',false),
    ('store-ready','[Demo] Caja de desayuno','pickup','ready_for_pickup',false),
    ('store-delivered','[Demo] Taza artesanal','pickup','delivered',false),
    ('store-cancelled','[Demo] Cafe molido 250g','pickup','cancelled',false),
    ('warehouse-paid','[Demo] Canasta del valle','warehouse_delivery','paid',false),
    ('warehouse-ready','[Demo] Taza artesanal','warehouse_delivery','ready_for_pickup',false),
    ('warehouse-delivered','[Demo] Cafe molido 250g','warehouse_delivery','delivered',false),
    ('partner-store-ready','[Demo] Agenda de papel','pickup','ready_for_pickup',true),
    ('partner-warehouse-paid','[Demo] Agenda de papel','warehouse_delivery','paid',true)
  ) AS x(code,product,fulfillment,status,partner_buyer) LOOP
    IF EXISTS (SELECT 1 FROM marketplace_orders WHERE request_hash='local-demo:'||v_case.code) THEN CONTINUE; END IF;
    v_customer := CASE WHEN v_case.partner_buyer THEN v_partner ELSE v_buyer END;
    SELECT pp.*,b.owner_id,p.volume_tier INTO STRICT v_pub FROM product_publications pp
      JOIN products p ON p.id=pp.product_id JOIN businesses b ON b.id=pp.business_id
      WHERE p.name=v_case.product AND pp.status='active' ORDER BY pp.id LIMIT 1 FOR UPDATE OF pp;
    v_price := ceil(v_pub.unit_tinku_price*(1+COALESCE((SELECT value::numeric FROM system_config WHERE key='marketplace_service_fee_rate'),0)));
    v_reward := 0;
    IF v_case.fulfillment='warehouse_delivery' THEN
      SELECT COALESCE((SELECT value::int FROM system_config WHERE key='warehouse_delivery_reward_'||v_pub.volume_tier),3) INTO v_reward;
    END IF;
    v_total := v_price*v_qty+v_reward*v_qty;
    v_key := md5('tinku-local-demo:'||v_case.code)::uuid;
    INSERT INTO marketplace_orders(buyer_id,seller_id,status,payment_method,pickup_code,
      total_tinkus,seller_amount_tinkus,warehouse_delivery_fee_tinkus,fulfillment,
      pickup_business_id,warehouse_id,pickup_expires_at,client_request_id,request_hash)
    VALUES(v_customer,v_pub.owner_id,'paid','tinkus','TK-'||upper(encode(gen_random_bytes(8),'hex')),
      v_total,v_pub.unit_tinku_price*v_qty,v_reward*v_qty,v_case.fulfillment::fulfillment_method,
      CASE WHEN v_case.fulfillment='pickup' THEN v_pub.business_id END,
      CASE WHEN v_case.fulfillment='warehouse_delivery' THEN v_warehouse END,
      CASE WHEN v_case.status IN ('ready_for_pickup','delivered') THEN now()+interval '7 days' END,
      v_key,'local-demo:'||v_case.code) RETURNING id INTO v_order;
    PERFORM set_config('app.user_id',v_customer::text,true);
    PERFORM set_config('app.user_role',CASE WHEN v_case.partner_buyer THEN 'partner' ELSE 'user' END,true);
    v_tx := perform_tinku_spend(v_customer,v_total,'marketplace_order',v_order,'Demo local: compra '||v_case.code);
    UPDATE marketplace_orders SET payment_transaction_id=v_tx WHERE id=v_order;
    INSERT INTO marketplace_order_items(order_id,publication_id,product_id,business_id,quantity,
      unit_tinku_price,subtotal_tinkus,warehouse_reward_tinkus)
    VALUES(v_order,v_pub.id,v_pub.product_id,v_pub.business_id,v_qty,v_price,v_price*v_qty,v_reward*v_qty);
    UPDATE product_publications SET published_stock=published_stock-v_qty WHERE id=v_pub.id;
    IF v_case.fulfillment='warehouse_delivery' THEN
      UPDATE warehouse_inventory SET reserved_quantity=reserved_quantity+v_qty
        WHERE warehouse_id=v_warehouse AND product_id=v_pub.product_id;
      INSERT INTO deliveries(order_id,warehouse_id,reward_tinkus)
        VALUES(v_order,v_warehouse,v_reward*v_qty) RETURNING id INTO v_delivery;
    END IF;
    UPDATE marketplace_orders SET status=v_case.status::marketplace_order_status WHERE id=v_order;
    IF v_case.status='delivered' THEN
      PERFORM settle_marketplace_order(v_order);
      IF v_case.fulfillment='warehouse_delivery' THEN
        SELECT quantity INTO v_stock FROM warehouse_inventory WHERE warehouse_id=v_warehouse AND product_id=v_pub.product_id;
        UPDATE warehouse_inventory SET quantity=quantity-v_qty,reserved_quantity=reserved_quantity-v_qty
          WHERE warehouse_id=v_warehouse AND product_id=v_pub.product_id;
        INSERT INTO warehouse_product_history(warehouse_id,product_id,changed_by,previous_quantity,new_quantity,reason)
          VALUES(v_warehouse,v_pub.product_id,v_partner,v_stock,v_stock-v_qty,'Demo local: entrega completada');
        UPDATE deliveries SET status='delivered',picked_up_at=now(),delivered_at=now() WHERE id=v_delivery;
        PERFORM reward_warehouse_delivery(v_delivery);
      END IF;
    ELSIF v_case.status='cancelled' THEN
      PERFORM reverse_tinku_charge(v_tx,'Demo local: cancelacion del comprador');
      UPDATE product_publications SET published_stock=published_stock+v_qty WHERE id=v_pub.id;
      UPDATE marketplace_orders SET cancellation_reason='Demo local: cancelacion del comprador',
        cancelled_by=v_customer,cancelled_at=now() WHERE id=v_order;
      INSERT INTO marketplace_order_incidents(order_id,created_by,type,reason,status,resolved_at)
        VALUES(v_order,v_customer,'buyer_cancelled','Demo local: cancelacion del comprador','resolved',now());
    END IF;
    INSERT INTO notifications(user_id,title,message,type,entity_type,entity_id,route)
      VALUES(v_customer,'[Demo] Pedido de prueba','Pedido en estado '||v_case.status,
        'marketplace_order','marketplace_order',v_order,'/myMarketplaceOrders'),
      (v_pub.owner_id,'[Demo] Venta de prueba','Venta en estado '||v_case.status,
        'marketplace_order','marketplace_order',v_order,'/marketplaceSalesOrders');
    IF v_case.fulfillment='warehouse_delivery' THEN
      INSERT INTO notifications(user_id,title,message,type,entity_type,entity_id,route)
        VALUES(v_partner,'[Demo] Retiro en almacen','Pedido en estado '||v_case.status,
          'marketplace_order','marketplace_order',v_order,'/warehouses');
    END IF;
  END LOOP;
END;
$$;
