-- City list cleanup.
--
-- The app now treats its own list as the single source of truth for every Indian state, so the form
-- no longer reads lookup_cities for those states (only for places the app does not list, such as "Other").
-- These rows are therefore already ignored; deleting them keeps the table honest.
--   * Delhi neighbourhoods (the city list holds cities, not localities)
--   * spellings that duplicate a listed city: Ara = Arrah, Davangere = Davanagere,
--     Rajahmundry = Rajamahendravaram, Villupuram = Viluppuram
-- Members' saved cities are free text and are not touched.

delete from public.lookup_cities c
using public.lookup_states s
where c.state_id = s.id
  and (
    (s.name = 'Delhi' and c.name in
      ('Saket', 'Janakpuri', 'Karol Bagh', 'Dwarka', 'Lajpat Nagar', 'Rohini', 'Mayur Vihar', 'Vasant Kunj', 'Pitampura'))
    or (s.name = 'Bihar' and c.name = 'Ara')
    or (s.name = 'Karnataka' and c.name = 'Davangere')
    or (s.name = 'Andhra Pradesh' and c.name = 'Rajahmundry')
    or (s.name = 'Tamil Nadu' and c.name = 'Villupuram')
  );
