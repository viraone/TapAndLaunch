-- ONE-TIME seed script for the Dec 19 flyer job (for show date 12-25-2026).
--
-- DO NOT RUN YET: apply only after migration 0070 is live and Viradeth approves.
-- Replace <JOB_UUID> with the exact id of the Dec 19 failed row in public.client_flyer_jobs
-- (the row starting with bb2c8f2f-...).
-- Uses ~/RickShawHAHA/12-25-2026/caption.txt (NOT caption-2.txt).

update public.client_flyer_jobs
set
  is_flyer = true,
  show_date = '12-25-2026',
  caption_file = 'caption.txt',
  caption_text = $caption$Christmas Day Comedy Open Mic & Food Drive

Sign up to perform at stagetimepnw.tapandlaunch.com

Not everyone celebrates Christmas, and sometimes those who do could use a little break from the family.

Come hang out with us at @rickshawseattle for a special Read the Room open mic benefiting the Ballard Food Bank.

This is about coming together, having some laughs and supporting our community. Bring a nonperishable food donation if you can, but everyone is welcome!

Friday, December 25 | 7-9 PM
322 N. 105th St., Seattle
Free show
Karaoke to follow

All ages welcome, but expect adult comedy. Parental discretion advised.

#SeattleComedy #ReadTheRoom #BallardFoodBank #Community #SeattleOpenMic$caption$,
  updated_at = now()
where id = '<JOB_UUID>'
  and app_id = '2e9e51a2-5d8e-4d14-9c7d-0b97ee42e369'
  and (show_date is null or show_date = '12-25-2026');
