-- Propojení XP ze her s webovým účtem na vevit.cz.
--
-- Databáze je sdílená se schématem `public` webu. XP z her se připisuje
-- voláním `public.award_xp(user_id, 'games.xp', run_id, amount)`, které
-- zapíše do `public.xp_ledger` a zvedne `public.users.xp` a `level`.
-- Tahle migrace jen přidá pravidlo `games.xp`; jinak by funkce vracela
-- `unknown_source`.
--
--  - bez denního stropu (strop řeší XP pravidla her),
--  - bez tarifního bonusu (`bonus_applies = false`), aby XP na webu
--    odpovídalo tomu, co hráč viděl ve hře. Chceš-li bonus tarifu i tady,
--    změň na true.
--
-- Spouští se na stejné databázi jako ostatní migrace. Je bezpečná opakovat.

insert into public.xp_rules (source, amount, max_amount, daily_cap, bonus_applies, active)
values ('games.xp', null, null, null, false, true)
on conflict (source) do update
  set amount = null, max_amount = null, daily_cap = null,
      bonus_applies = false, active = true;
