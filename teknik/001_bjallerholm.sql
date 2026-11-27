-- Bjällerholm 1.0 – kör en gång i Supabase SQL Editor i avsett projekt.
-- Inga facit eller riktiga namn i databasen. Inga klientgrants.
BEGIN;
CREATE TABLE public.bj_game_state (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), mode text UNIQUE NOT NULL CHECK (mode IN ('live','test')),
 generation bigint NOT NULL DEFAULT 1, revision bigint NOT NULL DEFAULT 0,
 signal_topic uuid NOT NULL DEFAULT gen_random_uuid(), act smallint NOT NULL DEFAULT 1 CHECK (act BETWEEN 1 AND 3),
 final_accusation text[], final_revealed boolean NOT NULL DEFAULT false, published_round_id uuid,
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (NOT final_revealed OR final_accusation IS NOT NULL)
);
CREATE TABLE public.bj_role_claims (
 game_id uuid NOT NULL REFERENCES public.bj_game_state(id) ON DELETE CASCADE,
 role_id text NOT NULL CHECK (role_id ~ '^role-(0[1-9]|1[0-3])$'),
 token_hash text NOT NULL CHECK (token_hash ~ '^[0-9a-f]{64}$'), claimed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(game_id,role_id), UNIQUE(game_id,token_hash)
);
CREATE TABLE public.bj_clue_status (
 game_id uuid NOT NULL REFERENCES public.bj_game_state(id) ON DELETE CASCADE,
 clue_id text NOT NULL CHECK (clue_id ~ '^(L(0[1-9]|10)|R0[1-5])$'),
 revealed boolean NOT NULL DEFAULT false, changed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(game_id,clue_id)
);
CREATE TABLE public.bj_voting_rounds (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), game_id uuid NOT NULL REFERENCES public.bj_game_state(id) ON DELETE CASCADE,
 round_no integer NOT NULL CHECK (round_no > 0), parent_round_id uuid, kind text NOT NULL CHECK (kind IN ('main','runoff')),
 candidate_ids text[] NOT NULL CHECK (cardinality(candidate_ids) >= 2),
 eligible_ids text[] NOT NULL CHECK (cardinality(eligible_ids) >= 1),
 opened_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz,
 UNIQUE(game_id,round_no), UNIQUE(game_id,id), CHECK ((kind='main')=(parent_round_id IS NULL)), CHECK (closed_at IS NULL OR closed_at >= opened_at)
);
ALTER TABLE public.bj_voting_rounds ADD FOREIGN KEY(game_id,parent_round_id) REFERENCES public.bj_voting_rounds(game_id,id) ON DELETE CASCADE;
CREATE UNIQUE INDEX bj_one_open_round ON public.bj_voting_rounds(game_id) WHERE closed_at IS NULL;
CREATE TABLE public.bj_votes (
 game_id uuid NOT NULL, round_id uuid NOT NULL, voter_role_id text NOT NULL CHECK (voter_role_id ~ '^role-(0[1-9]|1[0-3])$'),
 choices text[] NOT NULL CHECK (cardinality(choices) >= 1), submitted_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(round_id,voter_role_id), FOREIGN KEY(game_id,round_id) REFERENCES public.bj_voting_rounds(game_id,id) ON DELETE CASCADE
);
-- Intern, distribuerad broms för inträdeskod/PIN. Endast HMAC av nyckel/IP, aldrig rå IP.
CREATE TABLE public.bj_login_limits (
 scope text PRIMARY KEY, window_start timestamptz NOT NULL DEFAULT now(), attempts integer NOT NULL DEFAULT 1 CHECK (attempts > 0)
);
INSERT INTO public.bj_game_state(mode) VALUES ('live'),('test');

-- Service-only funktioner. Next.js måste verifiera inbjudan och GM-session FÖRE anrop.
-- Alla mutationer låser samma game_state-rad: reset/claim/close/vote kan inte korsa varandra.
CREATE FUNCTION public.bj_valid_roles(p_ids text[], p_min integer DEFAULT 1) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
 SELECT coalesce(cardinality(p_ids)>=p_min AND cardinality(p_ids)<=13
  AND cardinality(p_ids)=(SELECT count(DISTINCT x) FROM unnest(p_ids) x)
  AND NOT EXISTS(SELECT 1 FROM unnest(p_ids) x WHERE x IS NULL OR x !~ '^role-(0[1-9]|1[0-3])$'),false);
$$;
CREATE FUNCTION public.bj_lock_game(p_game uuid,p_generation bigint) RETURNS public.bj_game_state
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE g public.bj_game_state;
BEGIN
 SELECT * INTO g FROM public.bj_game_state WHERE id=p_game FOR UPDATE;
 IF NOT FOUND OR g.generation IS DISTINCT FROM p_generation THEN RAISE EXCEPTION 'STALE_SESSION'; END IF;
 RETURN g;
END; $$;
CREATE FUNCTION public.bj_touch(p_game uuid) RETURNS void LANGUAGE sql SET search_path = '' AS $$
 UPDATE public.bj_game_state SET revision=revision+1,updated_at=now() WHERE id=p_game;
$$;
CREATE FUNCTION public.bj_claim(p_game uuid,p_generation bigint,p_role text,p_hash text) RETURNS text
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE g public.bj_game_state; existing text;
BEGIN
 g:=public.bj_lock_game(p_game,p_generation);
 IF g.final_accusation IS NOT NULL THEN RAISE EXCEPTION 'GAME_LOCKED'; END IF;
 IF NOT public.bj_valid_roles(ARRAY[p_role]) OR p_hash IS NULL OR p_hash !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'INVALID_CLAIM'; END IF;
 SELECT role_id INTO existing FROM public.bj_role_claims WHERE game_id=p_game AND token_hash=p_hash;
 IF FOUND THEN
  IF existing=p_role THEN RETURN existing; ELSE RAISE EXCEPTION 'ALREADY_CLAIMED'; END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM public.bj_role_claims WHERE game_id=p_game AND role_id=p_role) THEN RAISE EXCEPTION 'ROLE_TAKEN'; END IF;
 INSERT INTO public.bj_role_claims(game_id,role_id,token_hash) VALUES(p_game,p_role,p_hash);
 PERFORM public.bj_touch(p_game); RETURN p_role;
END; $$;
CREATE FUNCTION public.bj_release_role(p_game uuid,p_generation bigint,p_role text) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
 PERFORM public.bj_lock_game(p_game,p_generation);
 IF NOT public.bj_valid_roles(ARRAY[p_role]) THEN RAISE EXCEPTION 'INVALID_ROLE'; END IF;
 DELETE FROM public.bj_role_claims WHERE game_id=p_game AND role_id=p_role;
 -- Rösten tillhör rollen i rundan och får inte nollställas vid telefonbyte.
 PERFORM public.bj_touch(p_game);
END; $$;
CREATE FUNCTION public.bj_set_clue(p_game uuid,p_generation bigint,p_clue text,p_revealed boolean) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
 PERFORM public.bj_lock_game(p_game,p_generation);
 INSERT INTO public.bj_clue_status(game_id,clue_id,revealed) VALUES(p_game,p_clue,p_revealed)
 ON CONFLICT(game_id,clue_id) DO UPDATE SET revealed=excluded.revealed,changed_at=now();
 PERFORM public.bj_touch(p_game);
END; $$;
CREATE FUNCTION public.bj_set_act(p_game uuid,p_generation bigint,p_act smallint) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
 PERFORM public.bj_lock_game(p_game,p_generation);
 UPDATE public.bj_game_state SET act=p_act WHERE id=p_game;
 PERFORM public.bj_touch(p_game);
END; $$;
CREATE FUNCTION public.bj_tally(p_game uuid,p_round uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE r public.bj_voting_rounds; result jsonb; n bigint;
BEGIN
 SELECT * INTO r FROM public.bj_voting_rounds WHERE game_id=p_game AND id=p_round;
 IF NOT FOUND THEN RAISE EXCEPTION 'ROUND_NOT_FOUND'; END IF;
 SELECT count(*) INTO n FROM public.bj_votes WHERE game_id=p_game AND round_id=p_round;
 SELECT coalesce(jsonb_agg(jsonb_build_object('candidateId',c,'count',cnt) ORDER BY cnt DESC,c),'[]'::jsonb) INTO result
 FROM (SELECT c,(SELECT count(*) FROM public.bj_votes v WHERE v.game_id=p_game AND v.round_id=p_round AND c=ANY(v.choices)) cnt FROM unnest(r.candidate_ids) c) q;
 RETURN jsonb_build_object('roundId',r.id,'roundNo',r.round_no,'closed',r.closed_at IS NOT NULL,'submitted',n,'eligible',cardinality(r.eligible_ids),'counts',result);
END; $$;
CREATE FUNCTION public.bj_open_round(p_game uuid,p_generation bigint,p_candidates text[],p_eligible text[] DEFAULT NULL,p_parent uuid DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE g public.bj_game_state; prev public.bj_voting_rounds; parent public.bj_voting_rounds; n integer; rid uuid; eligible text[]; all_roles text[]; ties bigint; score_types bigint;
BEGIN
 g:=public.bj_lock_game(p_game,p_generation);
 IF g.final_accusation IS NOT NULL THEN RAISE EXCEPTION 'FINAL_LOCKED'; END IF;
 IF NOT public.bj_valid_roles(p_candidates,2) THEN RAISE EXCEPTION 'INVALID_CANDIDATES'; END IF;
 SELECT array_agg('role-'||lpad(i::text,2,'0') ORDER BY i) INTO all_roles FROM generate_series(1,13) i;
 SELECT * INTO prev FROM public.bj_voting_rounds WHERE game_id=p_game ORDER BY round_no DESC LIMIT 1;
 IF NOT FOUND THEN
  IF p_parent IS NOT NULL THEN RAISE EXCEPTION 'INVALID_PARENT'; END IF;
  IF NOT (p_candidates @> all_roles AND p_candidates <@ all_roles) THEN RAISE EXCEPTION 'MAIN_REQUIRES_ALL_CANDIDATES'; END IF;
  SELECT coalesce(array_agg(role_id ORDER BY role_id),ARRAY[]::text[]) INTO eligible FROM public.bj_role_claims WHERE game_id=p_game;
  IF p_eligible IS NOT NULL THEN
   IF NOT public.bj_valid_roles(p_eligible) OR NOT (p_eligible <@ eligible) THEN RAISE EXCEPTION 'INVALID_ELIGIBILITY'; END IF;
   eligible:=p_eligible;
  END IF;
  IF NOT public.bj_valid_roles(eligible) THEN RAISE EXCEPTION 'NO_ELIGIBLE_ROLES'; END IF;
  n:=1;
 ELSE
  IF prev.closed_at IS NULL THEN RAISE EXCEPTION 'ROUND_ALREADY_OPEN'; END IF;
  SELECT * INTO parent FROM public.bj_voting_rounds WHERE game_id=p_game AND id=coalesce(p_parent,prev.id) AND closed_at IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_PARENT'; END IF;
  IF NOT (p_candidates <@ parent.candidate_ids) THEN RAISE EXCEPTION 'INVALID_RUNOFF_SCOPE'; END IF;
  SELECT count(DISTINCT cnt),max(cnt) INTO score_types,ties FROM (
    SELECT (SELECT count(*) FROM public.bj_votes v WHERE v.round_id=parent.id AND c=ANY(v.choices)) cnt FROM unnest(p_candidates) c
  ) q;
  IF score_types<>1 OR ties=0 THEN RAISE EXCEPTION 'NOT_POSITIVE_TIE'; END IF;
  -- Alla kandidater med samma röstetal i föregående runda måste inkluderas.
  IF EXISTS(SELECT 1 FROM unnest(parent.candidate_ids) c WHERE NOT(c=ANY(p_candidates)) AND
   (SELECT count(*) FROM public.bj_votes v WHERE v.round_id=parent.id AND c=ANY(v.choices))=ties) THEN RAISE EXCEPTION 'INCOMPLETE_TIE_GROUP'; END IF;
  eligible:=parent.eligible_ids;
  IF p_eligible IS NOT NULL AND NOT(p_eligible @> eligible AND p_eligible <@ eligible) THEN RAISE EXCEPTION 'RUNOFF_ELIGIBILITY_FIXED'; END IF;
  n:=prev.round_no+1;
 END IF;
 INSERT INTO public.bj_voting_rounds(game_id,round_no,parent_round_id,kind,candidate_ids,eligible_ids)
 VALUES(p_game,n,parent.id,CASE WHEN n=1 THEN 'main' ELSE 'runoff' END,p_candidates,eligible) RETURNING id INTO rid;
 -- Avpublicera tidigare resultat medan nästa omröstning pågår.
 UPDATE public.bj_game_state SET published_round_id=NULL WHERE id=p_game;
 PERFORM public.bj_touch(p_game); RETURN rid;
END; $$;
CREATE FUNCTION public.bj_cast_vote(p_game uuid,p_generation bigint,p_round uuid,p_hash text,p_choices text[]) RETURNS text
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE g public.bj_game_state; r public.bj_voting_rounds; voter text; old_choices text[];
BEGIN
 g:=public.bj_lock_game(p_game,p_generation);
 SELECT role_id INTO voter FROM public.bj_role_claims WHERE game_id=p_game AND token_hash=p_hash;
 IF NOT FOUND THEN RAISE EXCEPTION 'NO_ROLE_SESSION'; END IF;
 SELECT * INTO r FROM public.bj_voting_rounds WHERE game_id=p_game AND id=p_round;
 IF NOT FOUND OR NOT (voter=ANY(r.eligible_ids)) THEN RAISE EXCEPTION 'NOT_ELIGIBLE'; END IF;
 IF NOT public.bj_valid_roles(p_choices) OR NOT(p_choices <@ r.candidate_ids) OR voter=ANY(p_choices) THEN RAISE EXCEPTION 'INVALID_BALLOT'; END IF;
 SELECT choices INTO old_choices FROM public.bj_votes WHERE round_id=p_round AND voter_role_id=voter;
 IF FOUND THEN
  IF old_choices @> p_choices AND old_choices <@ p_choices THEN RETURN 'already_accepted'; END IF;
  RAISE EXCEPTION 'BALLOT_LOCKED';
 END IF;
 IF r.closed_at IS NOT NULL OR g.final_accusation IS NOT NULL THEN RAISE EXCEPTION 'ROUND_CLOSED'; END IF;
 INSERT INTO public.bj_votes(game_id,round_id,voter_role_id,choices) VALUES(p_game,p_round,voter,p_choices);
 PERFORM public.bj_touch(p_game); RETURN 'accepted';
END; $$;
CREATE FUNCTION public.bj_close_round(p_game uuid,p_generation bigint,p_round uuid,p_allow_incomplete boolean DEFAULT false) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE r public.bj_voting_rounds; n bigint;
BEGIN
 PERFORM public.bj_lock_game(p_game,p_generation);
 SELECT * INTO r FROM public.bj_voting_rounds WHERE game_id=p_game AND id=p_round;
 IF NOT FOUND THEN RAISE EXCEPTION 'ROUND_NOT_FOUND'; END IF;
 IF r.closed_at IS NOT NULL THEN RETURN; END IF;
 SELECT count(*) INTO n FROM public.bj_votes WHERE round_id=p_round;
 IF n<cardinality(r.eligible_ids) AND NOT coalesce(p_allow_incomplete,false) THEN RAISE EXCEPTION 'PENDING_VOTES'; END IF;
 UPDATE public.bj_voting_rounds SET closed_at=now() WHERE id=p_round;
 PERFORM public.bj_touch(p_game);
END; $$;
CREATE FUNCTION public.bj_publish_round(p_game uuid,p_generation bigint,p_round uuid) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
 PERFORM public.bj_lock_game(p_game,p_generation);
 IF p_round IS NOT NULL AND (NOT EXISTS(SELECT 1 FROM public.bj_voting_rounds WHERE game_id=p_game AND id=p_round AND closed_at IS NOT NULL)
 OR EXISTS(SELECT 1 FROM public.bj_voting_rounds WHERE game_id=p_game AND closed_at IS NULL)) THEN RAISE EXCEPTION 'ROUND_NOT_PUBLISHABLE'; END IF;
 UPDATE public.bj_game_state SET published_round_id=p_round WHERE id=p_game;
 PERFORM public.bj_touch(p_game);
END; $$;
CREATE FUNCTION public.bj_lock_accusation(p_game uuid,p_generation bigint,p_choices text[]) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE g public.bj_game_state;
BEGIN
 g:=public.bj_lock_game(p_game,p_generation);
 IF NOT public.bj_valid_roles(p_choices) THEN RAISE EXCEPTION 'INVALID_ACCUSATION'; END IF;
 IF g.final_accusation IS NOT NULL OR EXISTS(SELECT 1 FROM public.bj_voting_rounds WHERE game_id=p_game AND closed_at IS NULL)
 OR NOT EXISTS(SELECT 1 FROM public.bj_voting_rounds WHERE game_id=p_game AND closed_at IS NOT NULL) THEN RAISE EXCEPTION 'FINAL_NOT_READY'; END IF;
 UPDATE public.bj_game_state SET final_accusation=p_choices WHERE id=p_game;
 PERFORM public.bj_touch(p_game);
END; $$;
CREATE FUNCTION public.bj_unlock_accusation(p_game uuid,p_generation bigint) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE g public.bj_game_state;
BEGIN
 g:=public.bj_lock_game(p_game,p_generation);
 IF g.final_revealed THEN RAISE EXCEPTION 'FINAL_ALREADY_REVEALED'; END IF;
 UPDATE public.bj_game_state SET final_accusation=NULL WHERE id=p_game;
 PERFORM public.bj_touch(p_game);
END; $$;
CREATE FUNCTION public.bj_reveal_final(p_game uuid,p_generation bigint) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE g public.bj_game_state;
BEGIN
 g:=public.bj_lock_game(p_game,p_generation);
 IF g.final_accusation IS NULL THEN RAISE EXCEPTION 'FINAL_NOT_LOCKED'; END IF;
 UPDATE public.bj_game_state SET final_revealed=true WHERE id=p_game;
 PERFORM public.bj_touch(p_game);
END; $$;
CREATE FUNCTION public.bj_reset_game(p_game uuid,p_generation bigint) RETURNS bigint
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE g public.bj_game_state;
BEGIN
 g:=public.bj_lock_game(p_game,p_generation);
 DELETE FROM public.bj_voting_rounds WHERE game_id=p_game; -- cascade votes
 DELETE FROM public.bj_role_claims WHERE game_id=p_game;
 DELETE FROM public.bj_clue_status WHERE game_id=p_game;
 UPDATE public.bj_game_state SET generation=generation+1,revision=revision+1,signal_topic=gen_random_uuid(),act=1,
 final_accusation=NULL,final_revealed=false,published_round_id=NULL,updated_at=now() WHERE id=p_game;
 RETURN g.generation+1;
END; $$;
CREATE FUNCTION public.bj_take_login_attempt(p_scope text,p_limit integer,p_seconds integer) RETURNS boolean
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE n integer;
BEGIN
 IF p_scope IS NULL OR length(p_scope)>128 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 1000 OR p_seconds IS NULL OR p_seconds NOT BETWEEN 1 AND 86400 THEN RAISE EXCEPTION 'INVALID_LIMIT'; END IF;
 INSERT INTO public.bj_login_limits(scope,attempts) VALUES(p_scope,1)
 ON CONFLICT(scope) DO UPDATE SET attempts=CASE WHEN bj_login_limits.window_start<=now()-make_interval(secs=>p_seconds) THEN 1 ELSE least(bj_login_limits.attempts+1,1000000) END,
 window_start=CASE WHEN bj_login_limits.window_start<=now()-make_interval(secs=>p_seconds) THEN now() ELSE bj_login_limits.window_start END RETURNING attempts INTO n;
 RETURN n<=p_limit;
END; $$;

-- RLS deny by default; deny direct Data API access even with publishable/authenticated key.
DO $$ DECLARE t text; f record; BEGIN
 FOREACH t IN ARRAY ARRAY['bj_game_state','bj_role_claims','bj_clue_status','bj_voting_rounds','bj_votes','bj_login_limits'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated',t);
  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role',t);
 END LOOP;
 FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND left(p.proname,3)='bj_' LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated',f.sig);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',f.sig);
 END LOOP;
END $$;
COMMIT;
