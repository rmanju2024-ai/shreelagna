do $migration$
begin
  lock table public.profile_verification_cases in share row exclusive mode;

  -- Keep the owner's review that made it furthest. Retain other rows for
  -- staff history and send their evidence through the existing expiry cleanup.
  with ranked as (
    select c.id, (c.requested_by = p.created_by) as owner_matches, row_number() over (
      partition by c.profile_id
      order by (c.requested_by = p.created_by) desc, (c.status = 'requested'), c.created_at desc, c.id desc
    ) as open_rank
    from public.profile_verification_cases c join public.profiles p on p.id = c.profile_id
    where c.status in ('requested', 'in_review', 'appealed')
  )
  update public.profile_verification_cases c
  set status = 'expired',
      review_note = concat_ws(E'\n', nullif(c.review_note, ''), case when r.owner_matches
        then 'Closed because another review was already open.'
        else 'Closed because the request was not linked to the profile owner.'
      end),
      evidence_delete_after = least(c.evidence_delete_after, now())
  from ranked r
  where c.id = r.id and (not r.owner_matches or r.open_rank > 1);

  -- Keep simultaneous requests or appeals from opening a second review.
  create unique index if not exists profile_verification_cases_one_open_idx
    on public.profile_verification_cases (profile_id)
    where status in ('requested', 'in_review', 'appealed');

  drop policy if exists "members request own verification cases" on public.profile_verification_cases;
  create policy "members request own verification cases"
    on public.profile_verification_cases for insert to authenticated
    with check (
      requested_by = (select auth.uid())
      and document_type = 'identity'
      and status = 'requested'
      and exists (
        select 1 from public.profiles p
        where p.id = profile_verification_cases.profile_id and p.created_by = (select auth.uid())
      )
    );
end;
$migration$;
