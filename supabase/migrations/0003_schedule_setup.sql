-- Mega Escala | Base inicial para organização das escalas
-- Execute no SQL Editor do projeto Supabase do Mega Escala.
begin;

-- Funções iniciais da equipe. O Líder poderá criar outras pela interface.
insert into public.church_functions (name, description, active, display_order)
values
  ('Transmissão / Torre', 'Operação da transmissão e torre.', true, 1),
  ('Câmera 1', 'Câmera principal; função prioritária.', true, 2),
  ('Câmera 3', 'Câmera secundária; pode permanecer sem preenchimento.', true, 3)
on conflict (name) do update
set description = excluded.description,
    active = true,
    display_order = excluded.display_order;

-- Índices para abrir rapidamente a escala de cada evento.
create index if not exists idx_event_positions_event_priority
  on public.event_positions (event_id, priority);
create index if not exists idx_assignments_position_slot
  on public.assignments (event_position_id, slot_number);

commit;
