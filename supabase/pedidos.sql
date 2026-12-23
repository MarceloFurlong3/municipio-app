-- ══════════════════════════════════════════════════════════════════════════════
-- Tabla de pedidos 2027 (reemplaza Google Forms + hoja Solicitudes Generales)
-- NO aplicado todavía. Correr en Supabase solo con el OK de Marcelo.
-- ══════════════════════════════════════════════════════════════════════════════

-- Contador por tipo y año: BHI-0001-27, PIB-0001-27... (se reinicia cada año,
-- no depende del número de fila como en la planilla)
create table if not exists pedidos_contador (
  tipo   text    not null,
  anio   integer not null,
  ultimo integer not null default 0,
  primary key (tipo, anio)
);

create table if not exists pedidos (
  id               bigint generated always as identity primary key,
  numero           text unique,
  tipo             text not null check (tipo in ('BHI', 'PIB')),
  creado           timestamptz not null default now(),

  -- Lo que cargan los formularios (PIB = pedido interno, BHI = pedido de servicio)
  correo           text,              -- PIB: opcional. BHI: obligatorio (lo controla el formulario)
  sector           text,              -- PIB
  solicitante      text,              -- PIB
  oficina          text,              -- BHI
  tipo_servicio    text check (tipo_servicio in ('REPARACION', 'REPUESTOS', 'MANTENIMIENTO', 'SERVICE')),  -- BHI
  memo_url         text,              -- BHI: foto o PDF del memo
  legajo           text,              -- BHI
  telefono         text,              -- BHI: opcional, para avisar el pedido
  ri               text not null,
  ot_url           text,              -- foto o PDF de la orden de trabajo
  ot_ris           text[] not null default '{}',
  vale_url         text,
  vale_ris         text[] not null default '{}',
  presupuesto_urls text[] not null default '{}',
  detalle          text not null,

  -- Lo que completa Cristian (hoy columnas F a Y de Solicitudes Generales)
  aprobado         boolean not null default false,
  suministro       text,
  estado           text not null default 'Pendiente'
                   check (estado in ('Pendiente', 'Pase a Firma', 'Iniciado', 'aprobado', 'pase a fisico')),
  rechazo          text,
  orden_compra     text,
  observaciones    text,
  fecha_pase_firma date,
  fecha_iniciado   date,
  fecha_aprobado   date,
  fecha_fisico     date,
  eliminado        boolean not null default false
);

-- Asigna el número al insertar, sin saltos ni repetidos aunque entren dos a la vez
create or replace function pedidos_asignar_numero() returns trigger
language plpgsql as $$
declare
  a integer := extract(year from (now() at time zone 'America/Argentina/Buenos_Aires'))::int;
  n integer;
begin
  insert into pedidos_contador (tipo, anio, ultimo) values (new.tipo, a, 1)
  on conflict (tipo, anio) do update set ultimo = pedidos_contador.ultimo + 1
  returning ultimo into n;
  new.numero := new.tipo || '-' || lpad(n::text, 4, '0') || '-' || right(a::text, 2);
  return new;
end $$;

drop trigger if exists trg_pedidos_numero on pedidos;
create trigger trg_pedidos_numero before insert on pedidos
  for each row execute function pedidos_asignar_numero();

-- Bucket para las fotos (público para lectura, máximo 600 KB por archivo)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pedidos-fotos', 'pedidos-fotos', true, 614400,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

-- Seguridad (RLS): decidir con Marcelo antes de aplicar, según qué key usa
-- SUPA_MUNICIPIO_KEY en Vercel (si es la service key, no hacen falta políticas).
alter table pedidos enable row level security;
alter table pedidos_contador enable row level security;
